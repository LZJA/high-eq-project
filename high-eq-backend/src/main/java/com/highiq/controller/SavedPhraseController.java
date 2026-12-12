package com.highiq.controller;

import com.highiq.dto.ApiResponse;
import com.highiq.dto.CreateSavedPhraseRequest;
import com.highiq.dto.SavedPhraseDTO;
import com.highiq.dto.UpdateSavedPhraseRequest;
import com.highiq.service.SavedPhraseService;
import com.highiq.util.JwtUtil;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/phrases")
@CrossOrigin(origins = "*", maxAge = 3600)
public class SavedPhraseController {

    private final SavedPhraseService savedPhraseService;
    private final JwtUtil jwtUtil;

    public SavedPhraseController(SavedPhraseService savedPhraseService, JwtUtil jwtUtil) {
        this.savedPhraseService = savedPhraseService;
        this.jwtUtil = jwtUtil;
    }

    @GetMapping
    public ApiResponse<List<SavedPhraseDTO>> listPhrases(
            @RequestParam(required = false) String sceneTag,
            @RequestParam(required = false) String keyword,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("获取成功", savedPhraseService.listUserPhrases(userId, sceneTag, keyword));
        } catch (Exception e) {
            log.error("Failed to list saved phrases", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PostMapping
    public ApiResponse<SavedPhraseDTO> createPhrase(
            @Valid @RequestBody CreateSavedPhraseRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("已收藏到话术库", savedPhraseService.createPhrase(userId, request));
        } catch (Exception e) {
            log.error("Failed to create saved phrase", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @PatchMapping("/{phraseId}")
    public ApiResponse<SavedPhraseDTO> updatePhrase(
            @PathVariable String phraseId,
            @RequestBody UpdateSavedPhraseRequest request,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            return ApiResponse.success("更新成功", savedPhraseService.updatePhrase(userId, phraseId, request));
        } catch (Exception e) {
            log.error("Failed to update saved phrase", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    @DeleteMapping("/{phraseId}")
    public ApiResponse<Void> deletePhrase(
            @PathVariable String phraseId,
            @RequestHeader("Authorization") String authHeader) {
        try {
            String userId = getUserId(authHeader);
            savedPhraseService.deletePhrase(userId, phraseId);
            return ApiResponse.success("删除成功", null);
        } catch (Exception e) {
            log.error("Failed to delete saved phrase", e);
            return ApiResponse.error(500, e.getMessage());
        }
    }

    private String getUserId(String authHeader) {
        String token = authHeader.replace("Bearer ", "");
        return jwtUtil.getUserIdFromToken(token);
    }
}
