package com.qmlcare.account;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;

/** Blocks a login after 5 failures in 5 minutes. Kept in memory, so it covers one server. */
@Component
public class LoginLimiter {

    private static final int MAX_FAILURES = 5;
    private static final Duration WINDOW = Duration.ofMinutes(5);

    private final Map<String, List<Instant>> failures = new ConcurrentHashMap<>();

    public void check(String key) {
        List<Instant> recent = failures.computeIfPresent(key, (k, times) -> onlyRecent(times));
        if (recent != null && recent.size() >= MAX_FAILURES) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many failed attempts. Try again in a few minutes.");
        }
    }

    public void addFailure(String key) {
        failures.merge(key, List.of(Instant.now()), (old, added) -> Stream.concat(old.stream(), added.stream()).toList());
    }

    public void reset(String key) {
        failures.remove(key);
    }

    /** Returning null removes the entry, so the map does not grow for ever. */
    private static List<Instant> onlyRecent(List<Instant> times) {
        List<Instant> recent = times.stream().filter(t -> t.isAfter(Instant.now().minus(WINDOW))).toList();
        return recent.isEmpty() ? null : recent;
    }
}
