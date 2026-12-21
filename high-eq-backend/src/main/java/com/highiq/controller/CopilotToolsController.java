package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.service.CopilotTools;
import com.highiq.service.QwenAsrService;
import com.highiq.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/copilot")
@RequiredArgsConstructor
public class CopilotToolsController {
    private final CopilotTools tools;
    private final QwenAsrService asrService;
    private final JwtUtil jwt;
    private String user(String auth) { return jwt.getUserIdFromToken(auth.replace("Bearer ", "")); }

    @PostMapping("/transcribe")
    public ApiResponse<Map<String, String>> transcribe(
            @RequestHeader("Authorization") String auth,
            @RequestParam("audio") MultipartFile audio
    ) {
        // 校验已登录用户，语音转文字免费不扣点数
        user(auth);
        String text = asrService.transcribe(audio);
        return ApiResponse.success("识别成功", Map.of("text", text));
    }

    @PostMapping("/analyze")
    public ApiResponse<?> analyze(@RequestHeader("Authorization") String auth, @RequestBody CopilotTools.Analysis input) {
        return ApiResponse.success(tools.analyze(user(auth), input));
    }

    @GetMapping("/usage")
    public ApiResponse<?> usage(@RequestHeader("Authorization") String auth, @RequestParam(defaultValue = "1") int page) {
        return ApiResponse.success(tools.usage(user(auth), page));
    }

    @GetMapping("/memory/{profile}")
    public ApiResponse<?> memories(@RequestHeader("Authorization") String auth, @PathVariable String profile) {
        return ApiResponse.success(tools.memories(user(auth), profile));
    }

    @PostMapping("/memory/{profile}")
    public ApiResponse<?> add(@RequestHeader("Authorization") String auth, @PathVariable String profile, @RequestBody Map<String, String> input) {
        tools.save(user(auth), profile, input.get("content"), input.get("category"), input.get("source"));
        return memories(auth, profile);
    }

    @PostMapping("/memory/{profile}/batch")
    public ApiResponse<?> addBatch(@RequestHeader("Authorization") String auth, @PathVariable String profile, @RequestBody List<CopilotTools.MemoryInput> items) {
        tools.saveBatch(user(auth), profile, items);
        return memories(auth, profile);
    }

    @PutMapping("/memory/{profile}/{id}")
    public ApiResponse<?> update(@RequestHeader("Authorization") String auth, @PathVariable String profile, @PathVariable String id, @RequestBody CopilotTools.MemoryUpdate patch) {
        tools.update(user(auth), profile, id, patch);
        return memories(auth, profile);
    }

    @PostMapping("/memory/{profile}/extract")
    public ApiResponse<?> extract(@RequestHeader("Authorization") String auth, @PathVariable String profile, @RequestBody(required = false) Map<String, String> input) {
        String source = input == null ? null : input.get("source");
        return ApiResponse.success(tools.extractMemories(user(auth), profile, source));
    }

    @DeleteMapping("/memory/{profile}/{id}")
    public ApiResponse<?> delete(@RequestHeader("Authorization") String auth, @PathVariable String profile, @PathVariable String id) {
        tools.remove(user(auth), profile, id);
        return memories(auth, profile);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ApiResponse<?> invalid(IllegalArgumentException error) { return ApiResponse.error(400, error.getMessage()); }

    @ExceptionHandler(Exception.class)
    public ApiResponse<?> failed() { return ApiResponse.error(500, "操作失败，请稍后重试"); }
}
