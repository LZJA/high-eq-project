package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.highiq.dto.CreateSavedPhraseRequest;
import com.highiq.dto.SavedPhraseDTO;
import com.highiq.dto.UpdateSavedPhraseRequest;
import com.highiq.entity.SavedPhrase;
import com.highiq.mapper.SavedPhraseMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class SavedPhraseService extends ServiceImpl<SavedPhraseMapper, SavedPhrase> {

    public List<SavedPhraseDTO> listUserPhrases(String userId, String sceneTag, String keyword) {
        QueryWrapper<SavedPhrase> wrapper = new QueryWrapper<>();
        wrapper.eq("user_id", userId);
        if (sceneTag != null && !sceneTag.isBlank() && !"全部".equals(sceneTag.trim())) {
            wrapper.eq("scene_tag", sceneTag.trim());
        }
        if (keyword != null && !keyword.isBlank()) {
            String kw = keyword.trim();
            wrapper.and(w -> w.like("content", kw)
                    .or().like("style_label", kw)
                    .or().like("role_background", kw)
                    .or().like("scene_tag", kw));
        }
        wrapper.orderByDesc("is_pinned").orderByDesc("update_time").orderByDesc("create_time");
        return baseMapper.selectList(wrapper).stream()
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    @Transactional
    public SavedPhraseDTO createPhrase(String userId, CreateSavedPhraseRequest request) {
        String content = request.getContent() == null ? "" : request.getContent().trim();
        if (content.isEmpty()) {
            throw new RuntimeException("话术内容不能为空");
        }

        // 避免同一用户重复收藏完全相同的话术
        QueryWrapper<SavedPhrase> dupWrapper = new QueryWrapper<>();
        dupWrapper.eq("user_id", userId).eq("content", content).last("LIMIT 1");
        SavedPhrase existing = baseMapper.selectOne(dupWrapper);
        if (existing != null) {
            return toDTO(existing);
        }

        SavedPhrase phrase = SavedPhrase.builder()
                .id(UUID.randomUUID().toString())
                .userId(userId)
                .sourceSuggestionId(trimToNull(request.getSourceSuggestionId()))
                .folder(metadata(request.getFolder(),64))
                .tags(metadata(request.getTags(),255))
                .content(content)
                .reason(trimToNull(request.getReason()))
                .styleLabel(trimToNull(request.getStyleLabel()))
                .sceneTag(resolveSceneTag(request.getSceneTag(), request.getStyleLabel()))
                .roleBackground(trimToNull(request.getRoleBackground()))
                .isPinned(0)
                .build();
        baseMapper.insert(phrase);
        return toDTO(phrase);
    }

    @Transactional
    public SavedPhraseDTO updatePhrase(String userId, String phraseId, UpdateSavedPhraseRequest request) {
        SavedPhrase phrase = requireOwnPhrase(userId, phraseId);
        if (request.getContent() != null) {
            String trimmed = request.getContent().trim();
            if (trimmed.isEmpty()) {
                throw new RuntimeException("话术内容不能为空");
            }
            phrase.setContent(trimmed);
        }
        if (request.getSceneTag() != null) {
            phrase.setSceneTag(trimToNull(request.getSceneTag()));
        }
        if (request.getStyleLabel() != null) {
            phrase.setStyleLabel(trimToNull(request.getStyleLabel()));
        }
        if (request.getRoleBackground() != null) phrase.setRoleBackground(metadata(request.getRoleBackground(),255));
        if (request.getReason() != null) phrase.setReason(request.getReason().trim());
        if (request.getFolder() != null) phrase.setFolder(metadata(request.getFolder(),64));
        if (request.getTags() != null) phrase.setTags(metadata(request.getTags(),255));
        if (request.getIsPinned() != null) {
            phrase.setIsPinned(Boolean.TRUE.equals(request.getIsPinned()) ? 1 : 0);
        }
        baseMapper.updateById(phrase);
        return toDTO(baseMapper.selectById(phraseId));
    }

    @Transactional
    public void deletePhrase(String userId, String phraseId) {
        requireOwnPhrase(userId, phraseId);
        baseMapper.deleteById(phraseId);
    }

    private SavedPhrase requireOwnPhrase(String userId, String phraseId) {
        SavedPhrase phrase = baseMapper.selectById(phraseId);
        if (phrase == null || !userId.equals(phrase.getUserId())) {
            throw new RuntimeException("收藏话术不存在");
        }
        return phrase;
    }

    private String metadata(String value, int max) {
        if (value == null) return "";
        if (value.length() > max) throw new IllegalArgumentException("文件夹或标签过长");
        return value.trim();
    }

    private String resolveSceneTag(String sceneTag, String styleLabel) {
        if (sceneTag != null && !sceneTag.isBlank()) {
            return sceneTag.trim();
        }
        String label = styleLabel == null ? "" : styleLabel;
        if (label.contains("柔") || label.contains("安抚") || label.contains("陪伴")) return "安抚";
        if (label.contains("边界") || label.contains("拒绝")) return "婉拒";
        if (label.contains("负责") || label.contains("推进")) return "催办";
        if (label.contains("俏皮") || label.contains("亲近") || label.contains("甜")) return "升温";
        return "通用";
    }

    private String trimToNull(String value) {
        return value == null || value.trim().isEmpty() ? null : value.trim();
    }

    private SavedPhraseDTO toDTO(SavedPhrase phrase) {
        return SavedPhraseDTO.builder()
                .id(phrase.getId())
                .sourceSuggestionId(phrase.getSourceSuggestionId())
                .folder(phrase.getFolder()).tags(phrase.getTags())
                .content(phrase.getContent())
                .reason(phrase.getReason())
                .styleLabel(phrase.getStyleLabel())
                .sceneTag(phrase.getSceneTag())
                .roleBackground(phrase.getRoleBackground())
                .isPinned(phrase.getIsPinned() != null && phrase.getIsPinned() == 1)
                .createTime(phrase.getCreateTime())
                .updateTime(phrase.getUpdateTime())
                .build();
    }
}
