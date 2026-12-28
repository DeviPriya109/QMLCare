package com.qmlcare.dataset;

import com.qmlcare.account.SignedInUser;
import com.qmlcare.trainer.TrainerClient;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/datasets")
class DatasetController {

    private static final Map<String, String> EXAMPLES = Map.of(
            "breast-cancer", "Breast cancer (Wisconsin)", "wine", "Wine", "moons", "Two moons (artificial)");

    private final DatasetStore datasets;
    private final TrainerClient trainer;

    DatasetController(DatasetStore datasets, TrainerClient trainer) {
        this.datasets = datasets;
        this.trainer = trainer;
    }

    @GetMapping
    List<DatasetStore.Overview> list(@AuthenticationPrincipal SignedInUser user) {
        return datasets.list(user.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, Long> upload(@RequestParam MultipartFile file, @AuthenticationPrincipal SignedInUser user) throws IOException {
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().replaceFirst("(?i)\\.csv$", "").strip();
        return save(user, name.isEmpty() ? "Dataset" : name.substring(0, Math.min(name.length(), 100)), decode(file.getBytes()));
    }

    @PostMapping("/examples/{example}")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, Long> addExample(@PathVariable String example, @AuthenticationPrincipal SignedInUser user) {
        if (!EXAMPLES.containsKey(example)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "There is no such example.");
        }
        return save(user, EXAMPLES.get(example), trainer.example(example));
    }

    @GetMapping("/{id}")
    DatasetStore.Dataset read(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) {
        return datasets.read(id, user.id());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) {
        datasets.delete(id, user.id());
    }

    private Map<String, Long> save(SignedInUser user, String name, String csv) {
        return Map.of("id", datasets.add(user.id(), name, csv, trainer.inspect(csv)));
    }

    /** PostgreSQL cannot store the character 0, and wrongly decoded letters would only cause confusion later. */
    private static String decode(byte[] bytes) {
        try {
            String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
            if (text.indexOf('\0') < 0) {
                return text.startsWith("\uFEFF") ? text.substring(1) : text; // Excel adds this invisible mark
            }
        } catch (CharacterCodingException e) {
            // explained below
        }
        throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "This is not a text file. Save the table as \"CSV UTF-8\" and try again.");
    }
}
