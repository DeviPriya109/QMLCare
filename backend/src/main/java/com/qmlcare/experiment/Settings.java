package com.qmlcare.experiment;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** The same fields and limits as Settings in trainer/app/models.py. */
record Settings(
        @NotBlank(message = "Choose the column to predict.") String target,
        @NotNull @Size(max = 60) List<@NotNull String> ignored,
        @Min(value = 60, message = "Use 60 to 300 rows.") @Max(value = 300, message = "Use 60 to 300 rows.") int rows,
        @Min(value = 2, message = "Use 2 to 5 qubits.") @Max(value = 5, message = "Use 2 to 5 qubits.") int qubits,
        @Min(value = 1, message = "Use 1 to 3 layers.") @Max(value = 3, message = "Use 1 to 3 layers.") int layers,
        @NotNull FeatureMap featureMap) {

    enum FeatureMap { ANGLE, ZZ }
}
