package com.qmlcare.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    // BCrypt reads at most 72 bytes, so longer passwords are refused instead of silently cut.
    public record RegisterRequest(
            @NotBlank(message = "Enter your name.") @Size(max = 100, message = "The name is too long.") String fullName,
            @NotBlank(message = "Enter your email.") @Email(message = "Enter a valid email.") @Size(max = 255) String email,
            @NotNull(message = "Enter a password.") @Size(min = 8, max = 72, message = "Use 8 to 72 characters for the password.") String password) {
    }

    public record LoginRequest(@NotNull String email, @NotNull String password) {
    }

    public record UserResponse(long id, String fullName, String email) {
        static UserResponse of(User user) {
            return new UserResponse(user.getId(), user.getFullName(), user.getEmail());
        }
    }

    private final AccountService accounts;
    private final AuthenticationManager authentication;
    private final SecurityContextRepository contexts;
    private final LoginLimiter limiter;

    public AuthController(AccountService accounts, AuthenticationManager authentication,
                          SecurityContextRepository contexts, LoginLimiter limiter) {
        this.accounts = accounts;
        this.authentication = authentication;
        this.contexts = contexts;
        this.limiter = limiter;
    }

    @PostMapping("/register")
    UserResponse register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request, HttpServletResponse response) {
        accounts.register(body.fullName(), body.email(), body.password());
        return signIn(body.email(), body.password(), request, response);
    }

    @PostMapping("/login")
    UserResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        String key = request.getRemoteAddr() + ":" + AccountService.normalise(body.email());
        limiter.check(key);
        try {
            UserResponse user = signIn(body.email(), body.password(), request, response);
            limiter.reset(key);
            return user;
        } catch (AuthenticationException e) { // the same answer for an unknown email and a wrong password
            limiter.addFailure(key);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Email or password is incorrect.");
        }
    }

    @GetMapping("/me")
    UserResponse me(@AuthenticationPrincipal SignedInUser user) {
        return UserResponse.of(accounts.get(user.id()));
    }

    private UserResponse signIn(String email, String password, HttpServletRequest request, HttpServletResponse response) {
        Authentication result = authentication.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, password));
        if (request.getSession(false) != null) {
            request.changeSessionId(); // stops an attacker from reusing a session id they planted earlier
        }
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(result);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return UserResponse.of(accounts.get(((SignedInUser) result.getPrincipal()).id()));
    }
}
