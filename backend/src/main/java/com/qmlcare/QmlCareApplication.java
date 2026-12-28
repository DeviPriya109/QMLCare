package com.qmlcare;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class QmlCareApplication {

    public static void main(String[] args) {
        SpringApplication.run(QmlCareApplication.class, args);
    }
}
