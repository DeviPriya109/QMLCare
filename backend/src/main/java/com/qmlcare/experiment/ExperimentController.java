package com.qmlcare.experiment;

import com.qmlcare.account.SignedInUser;
import com.qmlcare.dataset.DatasetStore;
import com.qmlcare.trainer.TrainerClient;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
class ExperimentController {

    private final ExperimentStore experiments;
    private final DatasetStore datasets;
    private final TrainerClient trainer;

    ExperimentController(ExperimentStore experiments, DatasetStore datasets, TrainerClient trainer) {
        this.experiments = experiments;
        this.datasets = datasets;
        this.trainer = trainer;
    }

    /** Checks the settings and puts the experiment in the queue. ExperimentWorker runs it. */
    @PostMapping("/datasets/{datasetId}/experiments")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Map<String, Long> start(@PathVariable long datasetId, @Valid @RequestBody Settings settings, @AuthenticationPrincipal SignedInUser user) {
        String csv = datasets.csv(datasetId, user.id());
        if (experiments.hasUnfinished(user.id())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Your last experiment is still running. Please wait until it is done.");
        }
        trainer.check(csv, settings);
        return Map.of("id", experiments.add(datasetId, settings));
    }

    @GetMapping("/datasets/{datasetId}/experiments")
    List<ExperimentStore.Summary> history(@PathVariable long datasetId, @AuthenticationPrincipal SignedInUser user) {
        return experiments.history(datasetId, user.id());
    }

    @GetMapping("/experiments/{id}")
    ExperimentStore.Experiment read(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) {
        return experiments.find(id, user.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found."));
    }
}
