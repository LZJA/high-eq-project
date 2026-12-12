package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.service.CopilotTools;
import com.highiq.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/copilot")
@RequiredArgsConstructor
public class CopilotToolsController {
    private final CopilotTools tools;
    private final JwtUtil jwt;
    private String user(String auth) { return jwt.getUserIdFromToken(auth.replace("Bearer ", "")); }

    @PostMapping("/analyze")
    public ApiResponse<?> analyze(@RequestHeader("Authorization") String auth, @RequestBody CopilotTools.Analysis input) {
        return ApiResponse.success(tools.analyze(user(auth),input));
    }

    @GetMapping("/usage")
    public ApiResponse<?> usage(@RequestHeader("Authorization") String auth,@RequestParam(defaultValue="1") int page) {
        return ApiResponse.success(tools.usage(user(auth),page));
    }

    @GetMapping("/memory/{profile}")
    public ApiResponse<?> memories(@RequestHeader("Authorization") String auth,@PathVariable String profile) {
        return ApiResponse.success(tools.memories(user(auth),profile));
    }

    @PostMapping("/memory/{profile}")
    public ApiResponse<?> add(@RequestHeader("Authorization") String auth,@PathVariable String profile,@RequestBody Map<String,String> input) {
        tools.save(user(auth), profile, input.get("content"));
        return memories(auth,profile);
    }

    @DeleteMapping("/memory/{profile}/{id}")
    public ApiResponse<?> delete(@RequestHeader("Authorization") String auth,@PathVariable String profile,@PathVariable String id) {
        tools.remove(user(auth),profile,id);
        return memories(auth,profile);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ApiResponse<?> invalid(IllegalArgumentException error) { return ApiResponse.error(400,error.getMessage()); }

    @ExceptionHandler(Exception.class)
    public ApiResponse<?> failed() { return ApiResponse.error(500,"操作失败，请稍后重试"); }
}
