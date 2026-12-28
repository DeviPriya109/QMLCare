package com.qmlcare.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

/** Gives every error the same shape: {"detail": "..."}. */
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    public record ErrorBody(String detail) {
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ErrorBody> expected(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(new ErrorBody(e.getReason()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorBody> invalidInput(MethodArgumentNotValidException e) {
        String message = e.getFieldErrors().stream().map(f -> f.getDefaultMessage()).findFirst().orElse("Invalid input.");
        return ResponseEntity.unprocessableContent().body(new ErrorBody(message));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<ErrorBody> unreadable(Exception e) {
        return ResponseEntity.badRequest().body(new ErrorBody("The request is not valid."));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ErrorBody> tooLarge(MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).body(new ErrorBody("The file is larger than 2 MB."));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorBody> unexpected(Exception e) {
        // Spring's own errors, such as a malformed request, already carry the right status.
        if (e instanceof ErrorResponse known) {
            return ResponseEntity.status(known.getStatusCode()).body(new ErrorBody("The request is not valid."));
        }
        log.error("Unhandled error", e);
        return ResponseEntity.internalServerError().body(new ErrorBody("Something went wrong on the server. Please try again."));
    }
}
