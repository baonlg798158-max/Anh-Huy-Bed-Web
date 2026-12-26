package com.anhhuybed;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@org.springframework.scheduling.annotation.EnableAsync
public class AnhHuyBedApplication {
    public static void main(String[] args) {
        SpringApplication.run(AnhHuyBedApplication.class, args);
    }
}
