package com.qmlcare.trainer;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.function.Supplier;

/** Calls the Python service. This is the only class that knows its address. */
@Component
public class TrainerClient {

    private final RestClient http;

    TrainerClient(@Value("${qmlcare.trainer-url}") String url) {
        // The Python server speaks HTTP/1.1 only.
        var requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(5)).build());
        requests.setReadTimeout(Duration.ofMinutes(10)); // the size comparison trains up to 100 models
        this.http = RestClient.builder().baseUrl(url).requestFactory(requests).build();
    }

    public String example(String name) {
        return explained(() -> http.get().uri("/examples/{name}", name).retrieve().body(String.class));
    }

    public JsonNode inspect(String csv) {
        return post("/inspect", Map.of("csv", csv));
    }

    /** Fails with an explanation when these settings do not fit the data. */
    public void check(String csv, Object settings) {
        post("/check", Map.of("csv", csv, "settings", settings));
    }

    public JsonNode run(String path, String csv, Object settings) {
        return post(path, Map.of("csv", csv, "settings", settings));
    }

    public JsonNode circuits(Object settings) {
        return post("/circuits", settings);
    }

    private JsonNode post(String path, Object body) {
        return explained(() -> http.post().uri(path).body(body).retrieve().body(JsonNode.class));
    }

    /** Turns the trainer's explanation ("422: No column can be predicted...") into the same answer for our users. */
    private static <T> T explained(Supplier<T> call) {
        try {
            return call.get();
        } catch (HttpClientErrorException.UnprocessableContent e) {
            JsonNode detail = e.getResponseBodyAs(JsonNode.class).path("detail");
            String reason = detail.isString() ? detail.stringValue() : "These settings are not valid.";
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, reason);
        } catch (HttpClientErrorException.NotFound e) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Not found.");
        } catch (RestClientException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The training service did not answer. Please try again.", e);
        }
    }
}
