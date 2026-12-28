package com.qmlcare.account;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;

@Service
public class AccountService implements UserDetailsService {

    private final UserRepository users;
    private final PasswordEncoder passwords;

    public AccountService(UserRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    static String normalise(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    public User register(String fullName, String email, String password) {
        var taken = new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        if (users.existsByEmail(normalise(email))) {
            throw taken;
        }
        try {
            return users.saveAndFlush(new User(fullName.strip(), normalise(email), passwords.encode(password)));
        } catch (DataIntegrityViolationException e) { // the same email registered at the same moment
            throw taken;
        }
    }

    public User get(long id) {
        return users.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    @Override
    public UserDetails loadUserByUsername(String email) {
        return users.findByEmail(normalise(email)).map(SignedInUser::new)
                .orElseThrow(() -> new UsernameNotFoundException("Unknown email"));
    }
}
