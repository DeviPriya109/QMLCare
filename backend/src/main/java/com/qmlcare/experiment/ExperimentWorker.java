package com.qmlcare.experiment;

import com.qmlcare.trainer.TrainerClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/** Runs waiting experiments in the background, one after the other, so a request never waits for training. */
@Component
class ExperimentWorker {

    private static final Logger log = LoggerFactory.getLogger(ExperimentWorker.class);

    private final ExperimentStore experiments;
    private final TrainerClient trainer;

    ExperimentWorker(ExperimentStore experiments, TrainerClient trainer) {
        this.experiments = experiments;
        this.trainer = trainer;
    }

    @EventListener(ApplicationReadyEvent.class)
    void continueInterrupted() {
        int count = experiments.requeueInterrupted();
        if (count > 0) {
            log.info("{} interrupted experiments will continue", count);
        }
    }

    /** Looks for work half a second after the previous look ended, so two rounds never overlap. */
    @Scheduled(fixedDelay = 500, initialDelay = 1000)
    void work() {
        for (var job = experiments.takeNext(); job.isPresent(); job = experiments.takeNext()) {
            run(job.get());
        }
    }

    private void run(ExperimentStore.Job job) {
        List<Step> finished = experiments.finishedSteps(job.id()); // not empty after a restart
        for (Step step : Step.values()) {
            // Each result is saved at once, so the page can show progress.
            if (!finished.contains(step) && !experiments.addResult(job.id(), run(job, step))) {
                return; // deleted while it was running
            }
        }
        experiments.finish(job.id());
    }

    private ExperimentStore.Result run(ExperimentStore.Job job, Step step) {
        try {
            var output = step == Step.CIRCUITS ? trainer.circuits(job.settings()) : trainer.run(step.path, job.csv(), job.settings());
            return new ExperimentStore.Result(step, output, null);
        } catch (ResponseStatusException e) {
            log.error("Experiment {} failed at {}", job.id(), step, e);
            return new ExperimentStore.Result(step, null, e.getReason());
        }
    }
}
