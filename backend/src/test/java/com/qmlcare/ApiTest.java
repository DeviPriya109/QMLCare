package com.qmlcare;

import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Requests through security, services, the job queue and a real PostgreSQL database. Only the trainer is a stand-in. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiTest {

    private static final String SETTINGS = """
            {"target": "class", "ignored": ["id"], "rows": 100, "qubits": 3, "layers": 2, "featureMap": "ZZ"}""";

    private static final Map<String, String> received = new ConcurrentHashMap<>();
    private static HttpServer trainer;

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcClient db;
    private MockHttpSession asha;

    /** Answers like the Python service. The VQC always fails, and a target called "bad" is refused. */
    @DynamicPropertySource
    static void startTrainer(DynamicPropertyRegistry properties) throws IOException {
        trainer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        trainer.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            received.put(path, body);
            boolean refused = body.contains("\"bad\"") || body.contains("nonsense");
            int status = refused ? 422 : path.endsWith("VQC") ? 500 : 200;
            String answer = refused ? "{\"detail\":\"No column can be predicted.\"}" : switch (path) {
                case "/examples/wine" -> "a,b,class\n1,2,x\n";
                case "/inspect" -> "{\"rows\":80,\"columns\":[{\"name\":\"a\"},{\"name\":\"class\"}],\"targets\":[\"class\"]}";
                case "/models/SVM" -> "{\"f1\":{\"mean\":0.9,\"std\":0.1}}";
                case "/models/FOREST" -> "{\"f1\":{\"mean\":0.8,\"std\":0.1}}";
                default -> "{}";
            };
            byte[] bytes = answer.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", path.startsWith("/examples") ? "text/csv" : "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        trainer.start();
        properties.add("qmlcare.trainer-url", () -> "http://127.0.0.1:" + trainer.getAddress().getPort());
    }

    @AfterAll
    static void stopTrainer() {
        trainer.stop(0);
    }

    @BeforeEach
    void signUp() throws Exception {
        db.sql("DELETE FROM users").update();
        received.clear();
        asha = register("asha@example.com");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, MockHttpSession session, String body) throws Exception {
        return mvc.perform(request.session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private MockHttpSession register(String email) throws Exception {
        var body = "{\"fullName\":\"Test\",\"email\":\"%s\",\"password\":\"long-enough\"}".formatted(email);
        var result = send(post("/api/auth/register"), new MockHttpSession(), body).andExpect(status().isOk()).andReturn();
        return (MockHttpSession) result.getRequest().getSession();
    }

    private ResultActions upload(String name, byte[] content) throws Exception {
        return mvc.perform(multipart("/api/datasets").file(new MockMultipartFile("file", name, "text/csv", content)).session(asha).with(csrf()));
    }

    private static long idIn(ResultActions actions) throws Exception {
        return ((Number) JsonPath.read(actions.andReturn().getResponse().getContentAsString(), "$.id")).longValue();
    }

    private long createDataset() throws Exception {
        return idIn(upload("patients.csv", "\uFEFFa,class\n1,é\n".getBytes(StandardCharsets.UTF_8)).andExpect(status().isCreated()));
    }

    private ResultActions start(long dataset, String settings) throws Exception {
        return send(post("/api/datasets/" + dataset + "/experiments"), asha, settings);
    }

    private ResultActions waitFor(long experiment) throws Exception {
        for (int i = 0; i < 100; i++) {
            var actions = mvc.perform(get("/api/experiments/" + experiment).session(asha)).andExpect(status().isOk());
            if (actions.andReturn().getResponse().getContentAsString().contains("\"DONE\"")) {
                return actions;
            }
            Thread.sleep(100);
        }
        throw new AssertionError("The experiment did not finish.");
    }

    @Test
    void uploadsAndListsDatasets() throws Exception {
        long id = createDataset();
        mvc.perform(get("/api/datasets/" + id).session(asha))
                .andExpect(jsonPath("$.name").value("patients")).andExpect(jsonPath("$.profile.targets[0]").value("class"));
        assertThat(db.sql("SELECT csv FROM datasets").query(String.class).single()).isEqualTo("a,class\n1,é\n");
        send(post("/api/datasets/examples/wine"), asha, "").andExpect(status().isCreated());
        send(post("/api/datasets/examples/..%2Fhealth"), asha, "").andExpect(status().is4xxClientError());
        mvc.perform(get("/api/datasets").session(asha))
                .andExpect(jsonPath("$", hasSize(2))).andExpect(jsonPath("$[0].name").value("Wine"))
                .andExpect(jsonPath("$[0].rows").value(80)).andExpect(jsonPath("$[0].columns").value(2));
    }

    @Test
    void refusesUnusableFiles() throws Exception {
        upload("a.csv", "nonsense".getBytes()).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("No column can be predicted."));
        upload("photo.png", new byte[]{(byte) 0x89, 'P', 'N', 'G', 0}).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("This is not a text file. Save the table as \"CSV UTF-8\" and try again."));
        mvc.perform(get("/api/datasets").session(asha)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void anExperimentRunsInTheBackgroundAndKeepsFailuresApart() throws Exception {
        long dataset = createDataset();
        long experiment = idIn(start(dataset, SETTINGS).andExpect(status().isAccepted()));
        waitFor(experiment)
                .andExpect(jsonPath("$.datasetName").value("patients"))
                .andExpect(jsonPath("$.results", hasSize(9)))
                .andExpect(jsonPath("$.results[0].step").value("CIRCUITS"))
                .andExpect(jsonPath("$.results[6].step").value("VQC"))
                .andExpect(jsonPath("$.results[6].error").value("The training service did not answer. Please try again."))
                .andExpect(jsonPath("$.results[8].step").value("SIZES"));
        assertThat(received.get("/circuits")).contains("\"featureMap\":\"ZZ\"").doesNotContain("csv");
        assertThat(received.get("/noise")).contains("\"csv\":\"a,class", "\"ignored\":[\"id\"]");
        mvc.perform(get("/api/datasets/" + dataset + "/experiments").session(asha))
                .andExpect(jsonPath("$[0].bestModel").value("SVM")).andExpect(jsonPath("$[0].bestF1").value(0.9));
    }

    @Test
    void checksSettingsBeforeStarting() throws Exception {
        long dataset = createDataset();
        start(dataset, SETTINGS.replace("\"qubits\": 3", "\"qubits\": 20")).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Use 2 to 5 qubits."));
        start(dataset, SETTINGS.replace("\"class\"", "\"bad\"")).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("No column can be predicted."));
        start(dataset, SETTINGS.replace("ZZ", "XY")).andExpect(status().isBadRequest());
        db.sql("INSERT INTO experiments (dataset_id, status, settings, created_at) VALUES (?, 'RUNNING', ?::jsonb, now())")
                .params(dataset, SETTINGS).update();
        start(dataset, SETTINGS).andExpect(status().isConflict());
    }

    @Test
    void otherPeopleCannotSeeOrChangeAnything() throws Exception {
        long dataset = createDataset();
        long experiment = idIn(start(dataset, SETTINGS));
        waitFor(experiment);
        MockHttpSession ravi = register("ravi@example.com");
        mvc.perform(get("/api/datasets").session(ravi)).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/datasets/" + dataset + "/experiments").session(ravi)).andExpect(jsonPath("$", hasSize(0)));
        for (String path : List.of("/api/datasets/" + dataset, "/api/experiments/" + experiment)) {
            mvc.perform(get(path).session(ravi)).andExpect(status().isNotFound());
        }
        send(post("/api/datasets/" + dataset + "/experiments"), ravi, SETTINGS).andExpect(status().isNotFound());
        send(delete("/api/datasets/" + dataset), ravi, "").andExpect(status().isNotFound());

        send(delete("/api/datasets/" + dataset), asha, "").andExpect(status().isNoContent());
        assertThat(db.sql("SELECT count(*) FROM results").query(Long.class).single()).isZero();
    }

    @Test
    void loginIsProtected() throws Exception {
        mvc.perform(get("/api/datasets")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/datasets/examples/wine").session(asha)).andExpect(status().isForbidden());
        String wrong = "{\"email\":\"asha@example.com\",\"password\":\"wrong\"}";
        for (int i = 0; i < 5; i++) {
            send(post("/api/auth/login"), new MockHttpSession(), wrong).andExpect(status().isUnauthorized());
        }
        send(post("/api/auth/login"), new MockHttpSession(), wrong).andExpect(status().isTooManyRequests());
    }
}
