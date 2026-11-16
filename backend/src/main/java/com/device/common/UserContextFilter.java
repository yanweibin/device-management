package com.device.common;

import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
public class UserContextFilter implements Filter {

    private static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();

    public static String getCurrentUsername() {
        return CURRENT_USER.get();
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;
        String username = req.getHeader("X-Username");
        try {
            CURRENT_USER.set(username);
            chain.doFilter(request, response);
        } finally {
            CURRENT_USER.remove();
        }
    }
}
