package com.anhhuybed.common.web;

import org.springframework.http.HttpStatus;

public final class ApiExceptions {
    private ApiExceptions() {}

    public static abstract class DomainException extends RuntimeException {
        private final HttpStatus status;
        private final String errorCode;

        protected DomainException(HttpStatus status, String errorCode, String message) {
            super(message);
            this.status = status;
            this.errorCode = errorCode;
        }

        public HttpStatus getStatus() {
            return status;
        }

        public String getErrorCode() {
            return errorCode;
        }
    }

    public static class ResourceNotFoundException extends DomainException {
        public ResourceNotFoundException(String message) {
            super(HttpStatus.NOT_FOUND, "not_found", message);
        }
    }

    public static class ConflictException extends DomainException {
        public ConflictException(String message) {
            super(HttpStatus.CONFLICT, "conflict", message);
        }
    }

    public static class BusinessRuleException extends DomainException {
        public BusinessRuleException(String message) {
            super(HttpStatus.BAD_REQUEST, "business_rule", message);
        }
    }

    public static class UnauthorizedException extends DomainException {
        public UnauthorizedException(String message) {
            super(HttpStatus.UNAUTHORIZED, "unauthorized", message);
        }
    }

    public static class ForbiddenException extends DomainException {
        public ForbiddenException(String message) {
            super(HttpStatus.FORBIDDEN, "forbidden", message);
        }
    }

    public static class AccountLockedException extends DomainException {
        public AccountLockedException(String message) {
            super(HttpStatus.LOCKED, "account_locked", message);
        }
    }
}
