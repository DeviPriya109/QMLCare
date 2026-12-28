package com.qmlcare.experiment;

/** The parts of an experiment, in the order in which they run, with their address in the trainer. */
enum Step {
    CIRCUITS("/circuits"),
    LOGISTIC("/models/LOGISTIC"),
    FOREST("/models/FOREST"),
    SVM("/models/SVM"),
    SVM_ALL("/models/SVM_ALL"),
    QUANTUM_KERNEL("/models/QUANTUM_KERNEL"),
    VQC("/models/VQC"),
    NOISE("/noise"),
    SIZES("/sizes");

    final String path;

    Step(String path) {
        this.path = path;
    }
}
