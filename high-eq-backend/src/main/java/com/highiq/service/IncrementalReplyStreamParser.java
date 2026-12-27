package com.highiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.highiq.dto.SubtextInsightDTO;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Consumer;

/**
 * 增量流式 JSON 解析器（支持逐字打字机级实时输出及 basic / advanced / pro 分级专家诊断字段）：
 * 在模型流式输出 {"insight": {...}, "suggestions": [{...}, ...]} 的过程中，
 * 无需等待整个对象闭合，实时提取正在生成的 insight 与每条 suggestion 的部分字段并触发回调，
 * 让前端在首字到达后即可边生成边展示。
 */
public class IncrementalReplyStreamParser {
    private final ObjectMapper objectMapper;
    private final String analysisTier;
    private final Consumer<SubtextInsightDTO> onInsight;
    private final Consumer<Map<String, String>> onSuggestion;
    private final StringBuilder buffer = new StringBuilder();

    private String lastInsightSignature = "";
    private final Map<Integer, String> lastSuggestionSignatures = new HashMap<>();

    public IncrementalReplyStreamParser(
            ObjectMapper objectMapper,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        this(objectMapper, "basic", onInsight, onSuggestion);
    }

    public IncrementalReplyStreamParser(
            ObjectMapper objectMapper,
            String analysisTier,
            Consumer<SubtextInsightDTO> onInsight,
            Consumer<Map<String, String>> onSuggestion) {
        this.objectMapper = objectMapper;
        this.analysisTier = (analysisTier == null || analysisTier.isBlank()) ? "basic" : analysisTier;
        this.onInsight = onInsight;
        this.onSuggestion = onSuggestion;
    }

    public void append(String delta) {
        if (delta == null || delta.isEmpty()) {
            return;
        }
        buffer.append(delta);
        tryEmitInsight();
        tryEmitSuggestions();
    }

    public String getFullText() {
        return buffer.toString();
    }

    private void tryEmitInsight() {
        if (onInsight == null) {
            return;
        }
        String text = buffer.toString();
        int keyIdx = text.indexOf("\"insight\"");
        if (keyIdx < 0) return;
        int colonIdx = text.indexOf(':', keyIdx + 9);
        if (colonIdx < 0) return;
        int objStart = findNextNonWhitespace(text, colonIdx + 1);
        if (objStart < 0 || text.charAt(objStart) != '{') return;

        int objEnd = findMatchingBrace(text, objStart);
        String slice = objEnd >= 0 ? text.substring(objStart, objEnd + 1) : text.substring(objStart);

        String emotion = extractPartialJsonStringField(slice, "emotion");
        String subtext = extractPartialJsonStringField(slice, "subtext");
        String warning = extractPartialJsonStringField(slice, "warning");
        String memoryCategory = extractPartialJsonStringField(slice, "memoryCategory");
        String memoryContent = extractPartialJsonStringField(slice, "memoryContent");
        String powerDynamic = extractPartialJsonStringField(slice, "powerDynamic");
        String timingAdvice = extractPartialJsonStringField(slice, "timingAdvice");
        Integer topPickIndex = extractPartialJsonIntField(slice, "topPickIndex");
        String topPickReason = extractPartialJsonStringField(slice, "topPickReason");
        List<String> strategySteps = extractPartialJsonStringArray(slice, "strategySteps");
        String nextMoveIfCold = extractPartialJsonStringField(slice, "nextMoveIfCold");
        String nextMoveIfWarm = extractPartialJsonStringField(slice, "nextMoveIfWarm");

        if (emotion.isBlank() && subtext.isBlank() && warning.isBlank() && powerDynamic.isBlank()) {
            return;
        }

        String signature = analysisTier + "|" + emotion + "|" + subtext + "|" + warning + "|"
                + memoryCategory + "|" + memoryContent + "|" + powerDynamic + "|" + timingAdvice + "|"
                + topPickIndex + "|" + topPickReason + "|" + String.join("||", strategySteps) + "|"
                + nextMoveIfCold + "|" + nextMoveIfWarm;
        if (Objects.equals(signature, lastInsightSignature)) {
            return;
        }
        lastInsightSignature = signature;

        onInsight.accept(SubtextInsightDTO.builder()
                .analysisTier(analysisTier)
                .emotion(emotion)
                .subtext(subtext)
                .warning(warning)
                .memoryCategory(memoryContent.isBlank() ? null : memoryCategory)
                .memoryContent(memoryContent.isBlank() ? null : memoryContent)
                .powerDynamic(powerDynamic.isBlank() ? null : powerDynamic)
                .timingAdvice(timingAdvice.isBlank() ? null : timingAdvice)
                .topPickIndex(topPickIndex)
                .topPickReason(topPickReason.isBlank() ? null : topPickReason)
                .strategySteps(strategySteps.isEmpty() ? null : strategySteps)
                .nextMoveIfCold(nextMoveIfCold.isBlank() ? null : nextMoveIfCold)
                .nextMoveIfWarm(nextMoveIfWarm.isBlank() ? null : nextMoveIfWarm)
                .build());
    }

    private void tryEmitSuggestions() {
        if (onSuggestion == null) {
            return;
        }
        String text = buffer.toString();
        int keyIdx = text.indexOf("\"suggestions\"");
        if (keyIdx < 0) return;
        int bracketIdx = text.indexOf('[', keyIdx + 13);
        if (bracketIdx < 0) return;

        int cursor = bracketIdx + 1;
        int index = 0;
        while (cursor < text.length()) {
            int next = findNextNonWhitespace(text, cursor);
            if (next < 0) break;
            char ch = text.charAt(next);
            if (ch == ',') {
                cursor = next + 1;
                continue;
            }
            if (ch == ']') {
                break;
            }
            if (ch != '{') {
                break;
            }

            int objEnd = findMatchingBrace(text, next);
            boolean complete = objEnd >= 0;
            String slice = complete ? text.substring(next, objEnd + 1) : text.substring(next);

            String styleLabel = extractPartialJsonStringField(slice, "styleLabel");
            String content = extractPartialJsonStringField(slice, "content");
            String reason = extractPartialJsonStringField(slice, "reason");

            if (!styleLabel.isBlank() || !content.isBlank()) {
                String resolvedStyle = styleLabel.isBlank()
                        ? (complete ? ReplyStyleLabelParser.DEFAULT_STYLE_LABEL : "生成中")
                        : styleLabel;
                String resolvedReason = reason.isBlank()
                        ? (complete ? ReplyStyleLabelParser.DEFAULT_REASON : "")
                        : reason;
                String sig = resolvedStyle + "|" + content + "|" + resolvedReason + "|" + complete;
                if (!Objects.equals(sig, lastSuggestionSignatures.get(index))) {
                    lastSuggestionSignatures.put(index, sig);
                    Map<String, String> payload = new HashMap<>();
                    payload.put("index", String.valueOf(index));
                    payload.put("id", "stream-" + index);
                    payload.put("styleLabel", resolvedStyle);
                    payload.put("content", content);
                    payload.put("reason", resolvedReason);
                    payload.put("complete", String.valueOf(complete));
                    onSuggestion.accept(payload);
                }
            }

            if (!complete) {
                break;
            }
            index++;
            cursor = objEnd + 1;
        }
    }

    /**
     * 从可能尚未闭合的 JSON 对象片段中提取指定字符串字段的当前值（正确处理转义字符）。
     */
    private String extractPartialJsonStringField(String jsonSlice, String fieldName) {
        String token = "\"" + fieldName + "\"";
        int keyIdx = jsonSlice.indexOf(token);
        if (keyIdx < 0) return "";
        int colonIdx = jsonSlice.indexOf(':', keyIdx + token.length());
        if (colonIdx < 0) return "";
        int quoteStart = findNextNonWhitespace(jsonSlice, colonIdx + 1);
        if (quoteStart < 0 || jsonSlice.charAt(quoteStart) != '"') return "";
        return readJsonString(jsonSlice, quoteStart).value;
    }

    private Integer extractPartialJsonIntField(String jsonSlice, String fieldName) {
        String token = "\"" + fieldName + "\"";
        int keyIdx = jsonSlice.indexOf(token);
        if (keyIdx < 0) return null;
        int colonIdx = jsonSlice.indexOf(':', keyIdx + token.length());
        if (colonIdx < 0) return null;
        int valStart = findNextNonWhitespace(jsonSlice, colonIdx + 1);
        if (valStart < 0) return null;
        int i = valStart;
        if (i < jsonSlice.length() && jsonSlice.charAt(i) == '"') {
            i++;
        }
        int numStart = i;
        while (i < jsonSlice.length() && Character.isDigit(jsonSlice.charAt(i))) {
            i++;
        }
        if (i == numStart) return null;
        try {
            int parsed = Integer.parseInt(jsonSlice.substring(numStart, i));
            return (parsed >= 0 && parsed <= 4) ? parsed : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private List<String> extractPartialJsonStringArray(String jsonSlice, String fieldName) {
        List<String> items = new ArrayList<>();
        String token = "\"" + fieldName + "\"";
        int keyIdx = jsonSlice.indexOf(token);
        if (keyIdx < 0) return items;
        int colonIdx = jsonSlice.indexOf(':', keyIdx + token.length());
        if (colonIdx < 0) return items;
        int bracketStart = findNextNonWhitespace(jsonSlice, colonIdx + 1);
        if (bracketStart < 0 || jsonSlice.charAt(bracketStart) != '[') return items;

        int cursor = bracketStart + 1;
        while (cursor < jsonSlice.length()) {
            int next = findNextNonWhitespace(jsonSlice, cursor);
            if (next < 0) break;
            char ch = jsonSlice.charAt(next);
            if (ch == ',') {
                cursor = next + 1;
                continue;
            }
            if (ch == ']') {
                break;
            }
            if (ch != '"') {
                break;
            }
            ParsedString parsed = readJsonString(jsonSlice, next);
            if (!parsed.value.isBlank()) {
                items.add(parsed.value.trim());
            }
            if (!parsed.closed) {
                break;
            }
            cursor = parsed.nextIndex;
        }
        return items;
    }

    private record ParsedString(String value, int nextIndex, boolean closed) {}

    private ParsedString readJsonString(String text, int quoteStart) {
        StringBuilder out = new StringBuilder();
        boolean escaped = false;
        for (int i = quoteStart + 1; i < text.length(); i++) {
            char c = text.charAt(i);
            if (escaped) {
                switch (c) {
                    case '"', '\\', '/' -> out.append(c);
                    case 'n' -> out.append('\n');
                    case 'r' -> out.append('\r');
                    case 't' -> out.append('\t');
                    case 'u' -> {
                        if (i + 4 < text.length()) {
                            String hex = text.substring(i + 1, i + 5);
                            try {
                                out.append((char) Integer.parseInt(hex, 16));
                                i += 4;
                            } catch (NumberFormatException ignored) {
                                // Incomplete unicode escape
                            }
                        } else {
                            return new ParsedString(out.toString(), text.length(), false);
                        }
                    }
                    default -> out.append(c);
                }
                escaped = false;
            } else if (c == '\\') {
                escaped = true;
            } else if (c == '"') {
                return new ParsedString(out.toString(), i + 1, true);
            } else {
                out.append(c);
            }
        }
        return new ParsedString(out.toString(), text.length(), false);
    }

    private int findNextNonWhitespace(String text, int from) {
        for (int i = from; i < text.length(); i++) {
            if (!Character.isWhitespace(text.charAt(i))) {
                return i;
            }
        }
        return -1;
    }

    private int findMatchingBrace(String text, int openIndex) {
        int depth = 0;
        boolean inString = false;
        boolean escaped = false;
        for (int i = openIndex; i < text.length(); i++) {
            char c = text.charAt(i);
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (c == '\\') {
                    escaped = true;
                } else if (c == '"') {
                    inString = false;
                }
            } else {
                if (c == '"') {
                    inString = true;
                } else if (c == '{') {
                    depth++;
                } else if (c == '}') {
                    depth--;
                    if (depth == 0) {
                        return i;
                    }
                }
            }
        }
        return -1;
    }
}
