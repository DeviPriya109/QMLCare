package com.qmlcare.account;

import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/** What Spring Security keeps in the session. */
public final class SignedInUser implements UserDetails, CredentialsContainer {

    private final long id;
    private final String email;
    private String passwordHash;

    SignedInUser(User user) {
        this.id = user.getId();
        this.email = user.getEmail();
        this.passwordHash = user.getPasswordHash();
    }

    public long id() {
        return id;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    /** Called after login, so the hash does not stay in memory. */
    @Override
    public void eraseCredentials() {
        passwordHash = null;
    }

    /** There are no roles: every user has the same features and sees only their own projects. */
    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of();
    }
}
