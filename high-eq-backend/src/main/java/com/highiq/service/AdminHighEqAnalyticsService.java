package com.highiq.service;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.highiq.entity.*;
import com.highiq.mapper.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 高情商回复管理后台聚合分析服务：
 * 复用现有业务表输出 KPI、每日趋势、商业化转化漏斗、功能热力、高意向用户排行与单用户脱敏行为时间轴。
 */
@Service
@RequiredArgsConstructor
public class AdminHighEqAnalyticsService {

    private static final ZoneId CHINA_ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final UserMapper userMapper;
    private final GuestStatisticsMapper guestMapper;
    private final UserStatisticsMapper userStatsMapper;
    private final HistoryMapper historyMapper;
    private final ProfileChatHistoryMapper profileChatHistoryMapper;
    private final ReplyChatSessionMapper replyChatSessionMapper;
    private final PersonProfileMapper personProfileMapper;
    private final SavedPhraseMapper savedPhraseMapper;
    private final TalkTypeShareReportMapper talkTypeReportMapper;
    private final ManualPaymentOrderMapper orderMapper;
    private final ActivationCodeRedemptionMapper redemptionMapper;
    private final TrialFunnelEventMapper trialFunnelEventMapper;

    @Value("${analytics.test-usernames:ceshi,ceshi3,ceshi4,231519}")
    private String testUsernamesConfig;

    private Set<String> parseTestUsernames() {
        if (testUsernamesConfig == null || testUsernamesConfig.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(testUsernamesConfig.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(String::toLowerCase)
                .collect(Collectors.toSet());
    }

    private boolean isTestOrAdminUser(User u, Set<String> testUsernames) {
        if (u == null) return false;
        if ("ADMIN".equalsIgnoreCase(u.getRole())) return true;
        String uname = u.getUsername() == null ? "" : u.getUsername().trim().toLowerCase();
        return !uname.isEmpty() && testUsernames.contains(uname);
    }

    public Map<String, Object> getDashboard(int days, boolean excludeAdmin) {
        boolean allTime = (days == 0);
        int safeDays = allTime ? 0 : Math.max(1, Math.min(days < 0 ? 14 : days, 90));
        boolean todayMode = (safeDays == 1);
        int chartDays = allTime ? 30 : safeDays;
        LocalDate today = LocalDate.now(CHINA_ZONE);
        LocalDate startDate = allTime ? LocalDate.of(2020, 1, 1) : today.minusDays(safeDays - 1L);
        LocalDate chartStart = today.minusDays(chartDays - 1L);
        LocalDate weekAgo = today.minusDays(6L);

        Set<String> testUsernames = parseTestUsernames();
        List<User> rawUsers = safeList(userMapper.selectList(null));
        Set<String> excludedUserIds = rawUsers.stream()
                .filter(u -> excludeAdmin && isTestOrAdminUser(u, testUsernames))
                .map(User::getId)
                .collect(Collectors.toSet());

        List<User> users = rawUsers.stream()
                .filter(u -> !excludedUserIds.contains(u.getId()))
                .toList();
        Map<String, User> usersById = users.stream()
                .collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a));

        List<GuestStatistics> guests = safeList(guestMapper.selectList(null));
        List<UserStatistics> userStats = safeList(userStatsMapper.selectList(null)).stream()
                .filter(s -> s.getUserId() != null && !excludedUserIds.contains(s.getUserId()))
                .toList();
        List<History> histories = safeList(historyMapper.selectList(null)).stream()
                .filter(h -> h.getUserId() == null || !excludedUserIds.contains(h.getUserId()))
                .toList();
        List<ProfileChatHistory> profileHistories = safeList(profileChatHistoryMapper.selectList(null)).stream()
                .filter(h -> h.getUserId() == null || !excludedUserIds.contains(h.getUserId()))
                .toList();
        List<ReplyChatSession> sessions = safeList(replyChatSessionMapper.selectList(null)).stream()
                .filter(s -> s.getUserId() == null || !excludedUserIds.contains(s.getUserId()))
                .toList();
        List<PersonProfile> profiles = safeList(personProfileMapper.selectList(null)).stream()
                .filter(p -> p.getUserId() == null || !excludedUserIds.contains(p.getUserId()))
                .toList();
        List<SavedPhrase> savedPhrases = safeList(savedPhraseMapper.selectList(null)).stream()
                .filter(p -> p.getUserId() == null || !excludedUserIds.contains(p.getUserId()))
                .toList();
        List<TalkTypeShareReport> talkTypeReports = safeList(talkTypeReportMapper.selectList(null));
        List<ManualPaymentOrder> orders = safeList(orderMapper.selectList(null)).stream()
                .filter(o -> o.getUserId() == null || !excludedUserIds.contains(o.getUserId()))
                .toList();
        List<ActivationCodeRedemption> redemptions = safeList(redemptionMapper.selectList(null)).stream()
                .filter(r -> r.getUserId() == null || !excludedUserIds.contains(r.getUserId()))
                .toList();
        List<TrialFunnelEvent> trialEvents = safeList(trialFunnelEventMapper.selectList(null)).stream()
                .filter(e -> e.getUserId() == null || !excludedUserIds.contains(e.getUserId()))
                .toList();

        // 1. 按用户聚合统计
        Map<String, int[]> userStatAgg = new HashMap<>(); // [reply, profileReply, upgrade, lite, pro]
        Map<String, LocalDateTime> userLatestActive = new HashMap<>();
        Map<String, Set<LocalDate>> userActiveDates = new HashMap<>();

        for (User u : users) {
            if (u.getCreateTime() != null) {
                userLatestActive.put(u.getId(), u.getCreateTime());
                userActiveDates.computeIfAbsent(u.getId(), k -> new HashSet<>()).add(u.getCreateTime().toLocalDate());
            }
        }
        for (UserStatistics s : userStats) {
            int[] arr = userStatAgg.computeIfAbsent(s.getUserId(), k -> new int[5]);
            arr[0] += nvl(s.getReplyCount());
            arr[1] += nvl(s.getProfileReplyCount());
            arr[2] += nvl(s.getUpgradeClickCount());
            arr[3] += nvl(s.getLiteUpgradeClickCount());
            arr[4] += nvl(s.getProUpgradeClickCount());
            recordActivity(userLatestActive, userActiveDates, s.getUserId(), s.getUpdateTime());
        }

        // 每日活跃集合与计数 & 今日 24 小时分时段容器
        Map<LocalDate, Set<String>> dailyActiveActors = new HashMap<>();
        Map<LocalDate, Integer> dailyNewUsers = new HashMap<>();
        Map<LocalDate, Integer> dailyNewGuests = new HashMap<>();
        Map<LocalDate, Integer> dailyReplies = new HashMap<>();
        Map<LocalDate, Integer> dailyTalkType = new HashMap<>();
        Map<LocalDate, Integer> dailyPaidOrders = new HashMap<>();
        Map<LocalDate, Long> dailyRevenueCents = new HashMap<>();

        Map<Integer, Set<String>> hourlyActiveActors = new LinkedHashMap<>();
        Map<Integer, Integer> hourlyNewUsers = new LinkedHashMap<>();
        Map<Integer, Integer> hourlyNewGuests = new LinkedHashMap<>();
        Map<Integer, Integer> hourlyReplies = new LinkedHashMap<>();
        Map<Integer, Integer> hourlyTalkType = new LinkedHashMap<>();
        Map<Integer, Integer> hourlyPaidOrders = new LinkedHashMap<>();
        Map<Integer, Long> hourlyRevenueCents = new LinkedHashMap<>();
        for (int h = 0; h < 24; h++) {
            hourlyActiveActors.put(h, new HashSet<>());
            hourlyNewUsers.put(h, 0);
            hourlyNewGuests.put(h, 0);
            hourlyReplies.put(h, 0);
            hourlyTalkType.put(h, 0);
            hourlyPaidOrders.put(h, 0);
            hourlyRevenueCents.put(h, 0L);
        }

        for (User u : users) {
            LocalDate d = toDate(u.getCreateTime());
            if (d != null) {
                dailyNewUsers.merge(d, 1, Integer::sum);
                dailyActiveActors.computeIfAbsent(d, k -> new HashSet<>()).add("U:" + u.getId());
                if (d.equals(today)) {
                    int hr = u.getCreateTime().getHour();
                    hourlyNewUsers.merge(hr, 1, Integer::sum);
                    hourlyActiveActors.get(hr).add("U:" + u.getId());
                }
            }
        }
        for (GuestStatistics g : guests) {
            LocalDate cd = toDate(g.getCreateTime());
            if (cd != null) {
                dailyNewGuests.merge(cd, 1, Integer::sum);
                dailyActiveActors.computeIfAbsent(cd, k -> new HashSet<>()).add("G:" + g.getId());
                if (cd.equals(today)) {
                    int hr = g.getCreateTime().getHour();
                    hourlyNewGuests.merge(hr, 1, Integer::sum);
                    hourlyActiveActors.get(hr).add("G:" + g.getId());
                }
            }
            LocalDate ud = toDate(g.getUpdateTime());
            if (ud != null) {
                dailyActiveActors.computeIfAbsent(ud, k -> new HashSet<>()).add("G:" + g.getId());
                if (ud.equals(today)) {
                    hourlyActiveActors.get(g.getUpdateTime().getHour()).add("G:" + g.getId());
                }
            }
        }

        Map<String, Integer> userProfileCount = new HashMap<>();
        for (PersonProfile p : profiles) {
            if (p.getUserId() != null) {
                userProfileCount.merge(p.getUserId(), 1, Integer::sum);
                recordActivity(userLatestActive, userActiveDates, p.getUserId(), p.getCreateTime());
                LocalDate d = toDate(p.getCreateTime());
                if (d != null) {
                    dailyActiveActors.computeIfAbsent(d, k -> new HashSet<>()).add("U:" + p.getUserId());
                    if (d.equals(today)) {
                        hourlyActiveActors.get(p.getCreateTime().getHour()).add("U:" + p.getUserId());
                    }
                }
            }
        }

        Map<String, Integer> userSessionCount = new HashMap<>();
        int totalSessionTurns = 0;
        int sessionsWithTurns = 0;
        for (ReplyChatSession s : sessions) {
            int turns = Math.max(1, nvl(s.getTurnCount()));
            totalSessionTurns += turns;
            sessionsWithTurns++;
            if (s.getUserId() != null) {
                userSessionCount.merge(s.getUserId(), 1, Integer::sum);
                LocalDateTime st = s.getUpdateTime() != null ? s.getUpdateTime() : s.getCreateTime();
                recordActivity(userLatestActive, userActiveDates, s.getUserId(), st);
                LocalDate d = toDate(s.getCreateTime());
                if (d != null) {
                    dailyActiveActors.computeIfAbsent(d, k -> new HashSet<>()).add("U:" + s.getUserId());
                    dailyReplies.merge(d, 1, Integer::sum);
                    if (d.equals(today)) {
                        int hr = s.getCreateTime().getHour();
                        hourlyActiveActors.get(hr).add("U:" + s.getUserId());
                        hourlyReplies.merge(hr, 1, Integer::sum);
                    }
                }
            }
        }

        for (History h : histories) {
            if (h.getUserId() != null) {
                recordActivity(userLatestActive, userActiveDates, h.getUserId(), h.getCreateTime());
            }
            LocalDate d = toDate(h.getCreateTime());
            if (d != null) {
                dailyReplies.merge(d, 1, Integer::sum);
                if (h.getUserId() != null) {
                    dailyActiveActors.computeIfAbsent(d, k -> new HashSet<>()).add("U:" + h.getUserId());
                }
                if (d.equals(today)) {
                    int hr = h.getCreateTime().getHour();
                    hourlyReplies.merge(hr, 1, Integer::sum);
                    if (h.getUserId() != null) hourlyActiveActors.get(hr).add("U:" + h.getUserId());
                }
            }
        }
        for (ProfileChatHistory ph : profileHistories) {
            if (ph.getUserId() != null) {
                recordActivity(userLatestActive, userActiveDates, ph.getUserId(), ph.getCreateTime());
            }
            LocalDate d = toDate(ph.getCreateTime());
            if (d != null) {
                dailyReplies.merge(d, 1, Integer::sum);
                if (ph.getUserId() != null) {
                    dailyActiveActors.computeIfAbsent(d, k -> new HashSet<>()).add("U:" + ph.getUserId());
                }
                if (d.equals(today)) {
                    int hr = ph.getCreateTime().getHour();
                    hourlyReplies.merge(hr, 1, Integer::sum);
                    if (ph.getUserId() != null) hourlyActiveActors.get(hr).add("U:" + ph.getUserId());
                }
            }
        }
        for (SavedPhrase sp : savedPhrases) {
            if (sp.getUserId() != null) {
                recordActivity(userLatestActive, userActiveDates, sp.getUserId(), sp.getCreateTime());
            }
        }
        for (TalkTypeShareReport r : talkTypeReports) {
            LocalDate d = toDate(r.getCreateTime());
            if (d != null) {
                dailyTalkType.merge(d, 1, Integer::sum);
                if (d.equals(today)) {
                    hourlyTalkType.merge(r.getCreateTime().getHour(), 1, Integer::sum);
                }
            }
        }

        // 2. 订单与变现统计
        long totalRevenueCents = 0L;
        long revenue7dCents = 0L;
        int paidOrderCount = 0;
        int pendingOrderCount = 0;
        int rejectedOrderCount = 0;
        Set<String> orderSubmittedUsers = new HashSet<>();
        Set<String> paidOrderUsers = new HashSet<>();
        Map<String, Integer> userOrderCount = new HashMap<>();

        for (ManualPaymentOrder o : orders) {
            String st = o.getStatus() == null ? "" : o.getStatus().toUpperCase();
            boolean actuallyPaid = "ACTIVATED".equals(st)
                    || ("MAILED".equals(st)
                    && o.getActivationCodeId() != null && !o.getActivationCodeId().isBlank()
                    && o.getMailedTime() != null);
            if ("SUBMITTED".equals(st)) {
                pendingOrderCount++;
                if (o.getUserId() != null) orderSubmittedUsers.add(o.getUserId());
            } else if (actuallyPaid) {
                paidOrderCount++;
                long cents = nvl(o.getAmountCents());
                totalRevenueCents += cents;
                if (o.getUserId() != null) {
                    orderSubmittedUsers.add(o.getUserId());
                    paidOrderUsers.add(o.getUserId());
                    userOrderCount.merge(o.getUserId(), 1, Integer::sum);
                }
                LocalDateTime payDt = o.getMailedTime() != null ? o.getMailedTime() : o.getIssuedTime();
                LocalDate payDate = toDate(payDt);
                if (payDate != null) {
                    dailyPaidOrders.merge(payDate, 1, Integer::sum);
                    dailyRevenueCents.merge(payDate, cents, Long::sum);
                    if (payDate.equals(today)) {
                        int hr = payDt.getHour();
                        hourlyPaidOrders.merge(hr, 1, Integer::sum);
                        hourlyRevenueCents.merge(hr, cents, Long::sum);
                    }
                    if (!payDate.isBefore(weekAgo)) {
                        revenue7dCents += cents;
                    }
                }
            } else if ("REJECTED".equals(st)) {
                rejectedOrderCount++;
                if (o.getUserId() != null) orderSubmittedUsers.add(o.getUserId());
            }
        }
        Set<String> redeemedUsers = redemptions.stream()
                .map(ActivationCodeRedemption::getUserId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        // 3. 订阅分层与留存率
        int freeUsers = 0, liteUsers = 0, proUsers = 0;
        int d1Cohort = 0, d1Retained = 0;
        int d7Cohort = 0, d7Retained = 0;
        Set<String> paidUsersSet = new HashSet<>(paidOrderUsers);
        paidUsersSet.addAll(redeemedUsers);

        for (User u : users) {
            String tier = u.getSubscriptionTier() == null ? "free" : u.getSubscriptionTier().toLowerCase();
            if ("pro".equals(tier)) {
                proUsers++;
                paidUsersSet.add(u.getId());
            } else if ("lite".equals(tier)) {
                liteUsers++;
                paidUsersSet.add(u.getId());
            } else {
                freeUsers++;
            }

            LocalDate regDate = toDate(u.getCreateTime());
            if (regDate != null) {
                Set<LocalDate> activeSet = userActiveDates.getOrDefault(u.getId(), Set.of());
                if (!regDate.isAfter(today.minusDays(1))) {
                    d1Cohort++;
                    boolean retained = activeSet.stream().anyMatch(d -> d.isAfter(regDate));
                    if (retained) d1Retained++;
                }
                if (!regDate.isAfter(today.minusDays(7))) {
                    d7Cohort++;
                    boolean retained7 = activeSet.stream().anyMatch(d -> !d.isBefore(regDate.plusDays(7)));
                    if (retained7) d7Retained++;
                }
            }
        }

        // 4. DAU / WAU / 区间核心 KPI
        Set<String> wauSet = new HashSet<>();
        for (int i = 0; i < 7; i++) {
            wauSet.addAll(dailyActiveActors.getOrDefault(today.minusDays(i), Set.of()));
        }
        Set<String> rangeActiveSet = new HashSet<>();
        if (allTime) {
            for (Set<String> s : dailyActiveActors.values()) rangeActiveSet.addAll(s);
        } else {
            for (int i = 0; i < safeDays; i++) {
                rangeActiveSet.addAll(dailyActiveActors.getOrDefault(startDate.plusDays(i), Set.of()));
            }
        }
        int todayActiveUsers = dailyActiveActors.getOrDefault(today, Set.of()).size();
        int totalUserReplies = userStatAgg.values().stream().mapToInt(a -> a[0] + a[1]).sum();
        int totalGuestReplies = guests.stream().mapToInt(g -> nvl(g.getReplyCount())).sum();
        int totalReplies = Math.max(totalUserReplies + totalGuestReplies, histories.size() + profileHistories.size());

        // 严格按所选区间 [startDate..today] 过滤的集合与指标
        List<User> rangeUsers = users.stream().filter(u -> inRange(u.getCreateTime(), startDate, today, allTime)).toList();
        List<GuestStatistics> rangeGuests = guests.stream()
                .filter(g -> inRange(g.getUpdateTime() != null ? g.getUpdateTime() : g.getCreateTime(), startDate, today, allTime)
                        || inRange(g.getCreateTime(), startDate, today, allTime))
                .toList();
        int rangeNewGuestsCount = (int) guests.stream().filter(g -> inRange(g.getCreateTime(), startDate, today, allTime)).count();
        List<History> rangeHistories = histories.stream().filter(h -> inRange(h.getCreateTime(), startDate, today, allTime)).toList();
        List<ProfileChatHistory> rangeProfileHistories = profileHistories.stream().filter(h -> inRange(h.getCreateTime(), startDate, today, allTime)).toList();
        List<ReplyChatSession> rangeSessions = sessions.stream().filter(s -> inRange(s.getCreateTime(), startDate, today, allTime)).toList();
        List<PersonProfile> rangeProfiles = profiles.stream().filter(p -> inRange(p.getCreateTime(), startDate, today, allTime)).toList();
        List<SavedPhrase> rangeSavedPhrases = savedPhrases.stream().filter(p -> inRange(p.getCreateTime(), startDate, today, allTime)).toList();
        List<TalkTypeShareReport> rangeTalkTypeReports = talkTypeReports.stream().filter(r -> inRange(r.getCreateTime(), startDate, today, allTime)).toList();
        List<ActivationCodeRedemption> rangeRedemptions = redemptions.stream().filter(r -> inRange(r.getRedeemedTime(), startDate, today, allTime)).toList();

        long rangeRevenueCents = 0L;
        int rangePaidOrderCount = 0;
        int rangeRejectedOrderCount = 0;
        Set<String> rangeOrderSubmittedUsers = new HashSet<>();
        Set<String> rangePaidUsers = new HashSet<>();
        for (ManualPaymentOrder o : orders) {
            String st = o.getStatus() == null ? "" : o.getStatus().toUpperCase();
            LocalDateTime eventDt = o.getMailedTime() != null ? o.getMailedTime()
                    : (o.getIssuedTime() != null ? o.getIssuedTime()
                    : (o.getSubmittedTime() != null ? o.getSubmittedTime() : o.getCreateTime()));
            if (!inRange(eventDt, startDate, today, allTime)) continue;
            boolean actuallyPaid = "ACTIVATED".equals(st)
                    || ("MAILED".equals(st)
                    && o.getActivationCodeId() != null && !o.getActivationCodeId().isBlank()
                    && o.getMailedTime() != null);
            if ("SUBMITTED".equals(st)) {
                if (o.getUserId() != null) rangeOrderSubmittedUsers.add(o.getUserId());
            } else if (actuallyPaid) {
                rangePaidOrderCount++;
                rangeRevenueCents += nvl(o.getAmountCents());
                if (o.getUserId() != null) {
                    rangeOrderSubmittedUsers.add(o.getUserId());
                    rangePaidUsers.add(o.getUserId());
                }
            } else if ("REJECTED".equals(st)) {
                rangeRejectedOrderCount++;
                if (o.getUserId() != null) rangeOrderSubmittedUsers.add(o.getUserId());
            }
        }
        Set<String> rangeRedeemedUsers = rangeRedemptions.stream()
                .map(ActivationCodeRedemption::getUserId).filter(Objects::nonNull).collect(Collectors.toSet());
        if (allTime) {
            rangePaidUsers.addAll(paidUsersSet);
        } else {
            rangePaidUsers.addAll(rangeRedeemedUsers);
        }

        int rangeGuestRepliesSum = allTime
                ? totalGuestReplies
                : rangeGuests.stream().filter(g -> inRange(g.getCreateTime(), startDate, today, false)).mapToInt(g -> nvl(g.getReplyCount())).sum();
        int rangeRepliesTotal = allTime
                ? totalReplies
                : rangeHistories.size() + rangeProfileHistories.size() + rangeSessions.size() + rangeGuestRepliesSum;

        // 区间内留存（区间 >=7 天按区间内注册新客队列，今日或全量按全量队列）
        int scopedD1Cohort = d1Cohort, scopedD1Retained = d1Retained;
        int scopedD7Cohort = d7Cohort, scopedD7Retained = d7Retained;
        if (!allTime && !todayMode) {
            scopedD1Cohort = 0; scopedD1Retained = 0;
            scopedD7Cohort = 0; scopedD7Retained = 0;
            for (User u : rangeUsers) {
                LocalDate regDate = toDate(u.getCreateTime());
                if (regDate == null) continue;
                Set<LocalDate> activeSet = userActiveDates.getOrDefault(u.getId(), Set.of());
                if (!regDate.isAfter(today.minusDays(1))) {
                    scopedD1Cohort++;
                    if (activeSet.stream().anyMatch(d -> d.isAfter(regDate))) scopedD1Retained++;
                }
                if (!regDate.isAfter(today.minusDays(7))) {
                    scopedD7Cohort++;
                    if (activeSet.stream().anyMatch(d -> !d.isBefore(regDate.plusDays(7)))) scopedD7Retained++;
                }
            }
        }

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("todayActiveUsers", todayActiveUsers);
        kpi.put("wau7d", wauSet.size());
        kpi.put("rangeActiveUsers", rangeActiveSet.size());
        kpi.put("totalUsers", users.size());
        kpi.put("todayNewUsers", dailyNewUsers.getOrDefault(today, 0));
        kpi.put("rangeNewUsers", allTime ? users.size() : rangeUsers.size());
        kpi.put("totalGuests", guests.size());
        kpi.put("todayNewGuests", dailyNewGuests.getOrDefault(today, 0));
        kpi.put("rangeNewGuests", allTime ? guests.size() : rangeNewGuestsCount);
        kpi.put("totalReplies", totalReplies);
        kpi.put("todayReplies", dailyReplies.getOrDefault(today, 0));
        kpi.put("rangeReplies", rangeRepliesTotal);
        kpi.put("freeUsers", freeUsers);
        kpi.put("liteUsers", liteUsers);
        kpi.put("proUsers", proUsers);
        kpi.put("paidUsers", paidUsersSet.size());
        kpi.put("rangePaidUsers", rangePaidUsers.size());
        kpi.put("paidConversionRate", pct(paidUsersSet.size(), users.size()));
        kpi.put("rangePaidConversionRate", allTime
                ? pct(paidUsersSet.size(), users.size())
                : pct(rangePaidUsers.size(), Math.max(1, rangeUsers.size())));
        kpi.put("totalRevenueYuan", centsToYuan(totalRevenueCents));
        kpi.put("revenue7dYuan", centsToYuan(revenue7dCents));
        kpi.put("rangeRevenueYuan", centsToYuan(rangeRevenueCents));
        kpi.put("paidOrderCount", paidOrderCount);
        kpi.put("rangePaidOrderCount", rangePaidOrderCount);
        kpi.put("pendingOrderCount", pendingOrderCount);
        kpi.put("day1RetentionRate", pct(scopedD1Retained, scopedD1Cohort));
        kpi.put("day7RetentionRate", pct(scopedD7Retained, scopedD7Cohort));
        kpi.put("talkTypeReportCount", talkTypeReports.size());
        kpi.put("todayTalkTypeReports", dailyTalkType.getOrDefault(today, 0));
        kpi.put("rangeTalkTypeReports", rangeTalkTypeReports.size());

        // 5. 趋势数组（safeDays==1 时输出今日 00时~23时 分时段曲线；allTime 输出近 30 天趋势）
        List<Map<String, Object>> dailyTrend = new ArrayList<>();
        if (todayMode) {
            for (int h = 0; h < 24; h++) {
                Map<String, Object> pt = new LinkedHashMap<>();
                pt.put("date", String.format("%02d时", h));
                pt.put("dau", hourlyActiveActors.getOrDefault(h, Set.of()).size());
                pt.put("newUsers", hourlyNewUsers.getOrDefault(h, 0));
                pt.put("newGuests", hourlyNewGuests.getOrDefault(h, 0));
                pt.put("replies", hourlyReplies.getOrDefault(h, 0));
                pt.put("talkTypeReports", hourlyTalkType.getOrDefault(h, 0));
                pt.put("paidOrders", hourlyPaidOrders.getOrDefault(h, 0));
                pt.put("revenueYuan", centsToYuan(hourlyRevenueCents.getOrDefault(h, 0L)));
                dailyTrend.add(pt);
            }
        } else {
            for (int i = 0; i < chartDays; i++) {
                LocalDate d = chartStart.plusDays(i);
                Map<String, Object> pt = new LinkedHashMap<>();
                pt.put("date", d.format(DATE_FMT));
                pt.put("dau", dailyActiveActors.getOrDefault(d, Set.of()).size());
                pt.put("newUsers", dailyNewUsers.getOrDefault(d, 0));
                pt.put("newGuests", dailyNewGuests.getOrDefault(d, 0));
                pt.put("replies", dailyReplies.getOrDefault(d, 0));
                pt.put("talkTypeReports", dailyTalkType.getOrDefault(d, 0));
                pt.put("paidOrders", dailyPaidOrders.getOrDefault(d, 0));
                pt.put("revenueYuan", centsToYuan(dailyRevenueCents.getOrDefault(d, 0L)));
                dailyTrend.add(pt);
            }
        }

        // 6. 商业化转化漏斗（严格按所选时间区间）
        Set<String> rangeActiveRegUserIds = users.stream()
                .filter(u -> {
                    if (allTime) return true;
                    Set<LocalDate> dates = userActiveDates.getOrDefault(u.getId(), Set.of());
                    return dates.stream().anyMatch(d -> !d.isBefore(startDate) && !d.isAfter(today));
                })
                .map(User::getId)
                .collect(Collectors.toSet());

        int totalVisitors = allTime ? (guests.size() + users.size()) : (rangeGuests.size() + rangeActiveRegUserIds.size());
        int activeGuests = (int) rangeGuests.stream().filter(g -> nvl(g.getReplyCount()) > 0).count();
        Set<String> rangeRepliedUserIds = new HashSet<>();
        for (History h : rangeHistories) if (h.getUserId() != null) rangeRepliedUserIds.add(h.getUserId());
        for (ProfileChatHistory ph : rangeProfileHistories) if (ph.getUserId() != null) rangeRepliedUserIds.add(ph.getUserId());
        for (ReplyChatSession s : rangeSessions) if (s.getUserId() != null) rangeRepliedUserIds.add(s.getUserId());
        if (allTime) {
            for (User u : users) {
                int[] arr = userStatAgg.getOrDefault(u.getId(), new int[5]);
                if (arr[0] + arr[1] > 0) rangeRepliedUserIds.add(u.getId());
            }
        }
        int triedReplyCount = activeGuests + rangeRepliedUserIds.size();

        int guestUpgradeClickers = (int) rangeGuests.stream().filter(g -> nvl(g.getUpgradeClickCount()) > 0).count();
        int userUpgradeClickers = (int) users.stream().filter(u -> {
            if (!allTime && !rangeActiveRegUserIds.contains(u.getId())) return false;
            int[] arr = userStatAgg.getOrDefault(u.getId(), new int[5]);
            return arr[2] > 0 || arr[3] > 0 || arr[4] > 0;
        }).count();
        int totalUpgradeClickers = guestUpgradeClickers + userUpgradeClickers;

        int totalLiteClicks = rangeGuests.stream().mapToInt(g -> nvl(g.getLiteUpgradeClickCount())).sum()
                + users.stream().filter(u -> allTime || rangeActiveRegUserIds.contains(u.getId()))
                        .mapToInt(u -> userStatAgg.getOrDefault(u.getId(), new int[5])[3]).sum();
        int totalProClicks = rangeGuests.stream().mapToInt(g -> nvl(g.getProUpgradeClickCount())).sum()
                + users.stream().filter(u -> allTime || rangeActiveRegUserIds.contains(u.getId()))
                        .mapToInt(u -> userStatAgg.getOrDefault(u.getId(), new int[5])[4]).sum();

        List<Map<String, Object>> funnelSteps = buildFunnelSteps(List.of(
                new FunnelRaw("visitors", allTime ? "全站访问（游客+注册）" : "区间访问（游客+活跃注册）", totalVisitors),
                new FunnelRaw("replied", "体验过 AI 回复生成", triedReplyCount),
                new FunnelRaw("registered", allTime ? "完成账号注册" : "区间新增注册账号", allTime ? users.size() : rangeUsers.size()),
                new FunnelRaw("upgrade_click", "点击过会员升级", totalUpgradeClickers),
                new FunnelRaw("order_submitted", "提交过付费订单", rangeOrderSubmittedUsers.size()),
                new FunnelRaw("paid_effective", "已发码 / 会员生效", rangePaidUsers.size())
        ));

        int rangeSessionTurnsSum = rangeSessions.stream().mapToInt(s -> Math.max(1, nvl(s.getTurnCount()))).sum();
        int reviewedTotal = rangePaidOrderCount + rangeRejectedOrderCount;
        Map<String, Object> funnel = new LinkedHashMap<>();
        funnel.put("steps", funnelSteps);
        funnel.put("liteClickCount", totalLiteClicks);
        funnel.put("proClickCount", totalProClicks);
        funnel.put("approvalRate", reviewedTotal > 0 ? pct(rangePaidOrderCount, reviewedTotal) : null);
        funnel.put("avgSessionTurns", !rangeSessions.isEmpty()
                ? BigDecimal.valueOf((double) rangeSessionTurnsSum / rangeSessions.size()).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : 0.0);

        // 7. 功能热力排行（严格按所选时间区间）
        long historyUsers = rangeHistories.stream().map(History::getUserId).filter(Objects::nonNull).distinct().count();
        long profileReplyUsers = rangeProfileHistories.stream().map(ProfileChatHistory::getUserId).filter(Objects::nonNull).distinct().count();
        long sessionUsers = rangeSessions.stream().map(ReplyChatSession::getUserId).filter(Objects::nonNull).distinct().count();
        long profileUsers = rangeProfiles.stream().map(PersonProfile::getUserId).filter(Objects::nonNull).distinct().count();
        long savedPhraseUsers = rangeSavedPhrases.stream().map(SavedPhrase::getUserId).filter(Objects::nonNull).distinct().count();

        List<Map<String, Object>> featureUsage = new ArrayList<>();
        featureUsage.add(featureItem("reply", "普通高情商回复", (int) historyUsers + activeGuests, rangeHistories.size() + rangeGuestRepliesSum));
        featureUsage.add(featureItem("chat_session", "多轮继续对话", (int) sessionUsers, rangeSessions.size()));
        featureUsage.add(featureItem("profile_reply", "关系档案回复", (int) profileReplyUsers, rangeProfileHistories.size()));
        featureUsage.add(featureItem("person_profile", "新建人物档案", (int) profileUsers, rangeProfiles.size()));
        featureUsage.add(featureItem("talktype", "TalkType 测评报告", rangeTalkTypeReports.size(), rangeTalkTypeReports.size()));
        featureUsage.add(featureItem("saved_phrase", "金句收藏夹", (int) savedPhraseUsers, rangeSavedPhrases.size()));
        featureUsage.add(featureItem("upgrade_click", "点击会员升级", totalUpgradeClickers, totalLiteClicks + totalProClicks));
        featureUsage.add(featureItem("redemption", "兑换码激活", rangeRedeemedUsers.size(), rangeRedemptions.size()));
        featureUsage.sort((a, b) -> Integer.compare((int) b.get("count"), (int) a.get("count")));

        // 8. 活跃与高意向用户列表（严格按所选时间区间过滤）
        Map<String, Integer> rangeHistoryByUser = new HashMap<>();
        for (History h : rangeHistories) if (h.getUserId() != null) rangeHistoryByUser.merge(h.getUserId(), 1, Integer::sum);
        Map<String, Integer> rangeProfileChatByUser = new HashMap<>();
        for (ProfileChatHistory ph : rangeProfileHistories) if (ph.getUserId() != null) rangeProfileChatByUser.merge(ph.getUserId(), 1, Integer::sum);
        Map<String, Integer> rangeSessionByUser = new HashMap<>();
        for (ReplyChatSession s : rangeSessions) if (s.getUserId() != null) rangeSessionByUser.merge(s.getUserId(), 1, Integer::sum);

        List<Map<String, Object>> actorRows = new ArrayList<>();
        for (User u : users) {
            int[] arr = userStatAgg.getOrDefault(u.getId(), new int[5]);
            LocalDateTime lastAt = userLatestActive.getOrDefault(u.getId(), u.getCreateTime());
            if (!allTime && !rangeActiveRegUserIds.contains(u.getId())) {
                continue;
            }
            String tier = u.getSubscriptionTier() == null ? "free" : u.getSubscriptionTier().toLowerCase();
            int upgradeClicks = Math.max(arr[2], arr[3] + arr[4]);
            boolean highIntent = "free".equals(tier) && upgradeClicks > 0;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", u.getId());
            row.put("userId", u.getId());
            row.put("userType", "REGISTERED");
            row.put("identifier", u.getUsername() != null && !u.getUsername().isBlank() ? u.getUsername() : u.getEmail());
            row.put("email", u.getEmail());
            row.put("subscriptionTier", tier);
            row.put("replyCount", allTime ? arr[0] : rangeHistoryByUser.getOrDefault(u.getId(), 0));
            row.put("profileReplyCount", allTime ? arr[1] : rangeProfileChatByUser.getOrDefault(u.getId(), 0));
            row.put("sessionCount", allTime ? userSessionCount.getOrDefault(u.getId(), 0) : rangeSessionByUser.getOrDefault(u.getId(), 0));
            row.put("profileCount", userProfileCount.getOrDefault(u.getId(), 0));
            row.put("liteUpgradeClickCount", arr[3]);
            row.put("proUpgradeClickCount", arr[4]);
            row.put("upgradeClickCount", upgradeClicks);
            row.put("paidOrderCount", userOrderCount.getOrDefault(u.getId(), 0));
            row.put("highIntent", highIntent);
            row.put("createTime", formatTime(u.getCreateTime()));
            row.put("lastActiveAt", formatTime(lastAt));
            row.put("lastActiveEpoch", lastAt != null ? lastAt.atZone(CHINA_ZONE).toEpochSecond() : 0L);
            actorRows.add(row);
        }
        for (GuestStatistics g : guests) {
            LocalDateTime lastAt = g.getUpdateTime() != null ? g.getUpdateTime() : g.getCreateTime();
            if (!allTime && !inRange(lastAt, startDate, today, false) && !inRange(g.getCreateTime(), startDate, today, false)) {
                continue;
            }
            int upgradeClicks = Math.max(nvl(g.getUpgradeClickCount()), nvl(g.getLiteUpgradeClickCount()) + nvl(g.getProUpgradeClickCount()));
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", g.getId());
            row.put("userId", null);
            row.put("userType", "GUEST");
            row.put("identifier", formatGuestIp(g.getClientIp()));
            row.put("email", null);
            row.put("subscriptionTier", "guest");
            row.put("replyCount", nvl(g.getReplyCount()));
            row.put("profileReplyCount", 0);
            row.put("sessionCount", 0);
            row.put("profileCount", 0);
            row.put("liteUpgradeClickCount", nvl(g.getLiteUpgradeClickCount()));
            row.put("proUpgradeClickCount", nvl(g.getProUpgradeClickCount()));
            row.put("upgradeClickCount", upgradeClicks);
            row.put("paidOrderCount", 0);
            row.put("highIntent", upgradeClicks > 0);
            row.put("createTime", formatTime(g.getCreateTime()));
            row.put("lastActiveAt", formatTime(lastAt));
            row.put("lastActiveEpoch", lastAt != null ? lastAt.atZone(CHINA_ZONE).toEpochSecond() : 0L);
            actorRows.add(row);
        }
        actorRows.sort((a, b) -> Long.compare((long) b.get("lastActiveEpoch"), (long) a.get("lastActiveEpoch")));
        if (actorRows.size() > 300) {
            actorRows = actorRows.subList(0, 300);
        }

        // 8.5 绑邮箱领体验转化漏斗 & 防薅拦截统计（严格按所选时间区间）
        List<TrialFunnelEvent> rangeTrialEvents = trialEvents.stream()
                .filter(e -> inRange(e.getCreateTime(), startDate, today, allTime))
                .toList();
        Set<String> allPaidUserIds = orders.stream()
                .filter(o -> o.getUserId() != null && o.getStatus() != null
                        && Set.of("ISSUED", "MAILED", "ACTIVATED").contains(o.getStatus().toUpperCase()))
                .map(ManualPaymentOrder::getUserId)
                .collect(Collectors.toSet());

        Set<String> promptOpenUsers = new HashSet<>();
        Set<String> codeSentUsers = new HashSet<>();
        Set<String> verifiedUsers = new HashSet<>();
        Set<String> proTrialUsers = new HashSet<>();
        Set<String> visionTrialUsers = new HashSet<>();
        int promptOpenCount = 0;
        int codeSentCount = 0;
        int verifiedCount = 0;
        int proTrialUsedCount = 0;
        int visionTrialUsedCount = 0;
        int blockedCount = 0;
        Map<String, Integer> blockedByReason = new LinkedHashMap<>();
        Map<String, Integer> sourceBreakdown = new LinkedHashMap<>();

        for (TrialFunnelEvent ev : rangeTrialEvents) {
            String type = ev.getEventType() == null ? "" : ev.getEventType();
            String uid = ev.getUserId();
            switch (type) {
                case "email_prompt_open" -> {
                    promptOpenCount++;
                    if (uid != null) promptOpenUsers.add(uid);
                    String src = ev.getTriggerSource() == null || ev.getTriggerSource().isBlank()
                            ? "other" : ev.getTriggerSource();
                    sourceBreakdown.merge(src, 1, Integer::sum);
                }
                case "email_code_sent" -> {
                    codeSentCount++;
                    if (uid != null) codeSentUsers.add(uid);
                }
                case "email_verified" -> {
                    verifiedCount++;
                    if (uid != null) verifiedUsers.add(uid);
                }
                case "trial_pro_used" -> {
                    proTrialUsedCount++;
                    if (uid != null) proTrialUsers.add(uid);
                }
                case "trial_vision_used" -> {
                    visionTrialUsedCount++;
                    if (uid != null) visionTrialUsers.add(uid);
                }
                case "email_claim_blocked" -> {
                    blockedCount++;
                    String reason = ev.getDetail() == null || ev.getDetail().isBlank() ? "other" : ev.getDetail();
                    blockedByReason.merge(reason, 1, Integer::sum);
                }
                default -> {}
            }
        }
        // 漏斗逐层归并，避免前端关闭弹窗丢埋点导致下游大于上游
        Set<String> funnelVerified = new HashSet<>(verifiedUsers);
        Set<String> funnelCodeSent = new HashSet<>(codeSentUsers);
        funnelCodeSent.addAll(funnelVerified);
        Set<String> funnelPromptOpened = new HashSet<>(promptOpenUsers);
        funnelPromptOpened.addAll(funnelCodeSent);

        Set<String> funnelTrialUsed = new HashSet<>(proTrialUsers);
        funnelTrialUsed.addAll(visionTrialUsers);

        Set<String> funnelPaidAfterVerify = funnelVerified.stream()
                .filter(allPaidUserIds::contains)
                .collect(Collectors.toSet());

        List<Map<String, Object>> trialFunnelSteps = buildFunnelSteps(List.of(
                new FunnelRaw("prompt_opened", "触发绑邮箱领体验弹窗", funnelPromptOpened.size()),
                new FunnelRaw("code_sent", "填邮箱并发送验证码", funnelCodeSent.size()),
                new FunnelRaw("email_verified", "验证通过解锁体验礼包", funnelVerified.size()),
                new FunnelRaw("trial_used", "实际用掉 PRO/识图体验", funnelTrialUsed.size()),
                new FunnelRaw("paid_after_verify", "领体验后付费成交", funnelPaidAfterVerify.size())
        ));

        Map<String, Object> trialEmailFunnel = new LinkedHashMap<>();
        trialEmailFunnel.put("steps", trialFunnelSteps);
        trialEmailFunnel.put("promptOpenCount", promptOpenCount);
        trialEmailFunnel.put("codeSentCount", codeSentCount);
        trialEmailFunnel.put("verifiedCount", verifiedCount);
        trialEmailFunnel.put("verifiedUsers", funnelVerified.size());
        trialEmailFunnel.put("proTrialUsedUsers", proTrialUsers.size());
        trialEmailFunnel.put("proTrialUsedCount", proTrialUsedCount);
        trialEmailFunnel.put("visionTrialUsedUsers", visionTrialUsers.size());
        trialEmailFunnel.put("visionTrialUsedCount", visionTrialUsedCount);
        trialEmailFunnel.put("blockedCount", blockedCount);
        trialEmailFunnel.put("blockedByReason", blockedByReason);
        trialEmailFunnel.put("sourceBreakdown", sourceBreakdown);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("days", safeDays);
        resp.put("excludeAdmin", excludeAdmin);
        resp.put("excludedAdminCount", excludedUserIds.size());
        resp.put("generatedAt", LocalDateTime.now(CHINA_ZONE).format(TIME_FMT));
        resp.put("kpi", kpi);
        resp.put("dailyTrend", dailyTrend);
        resp.put("funnel", funnel);
        resp.put("trialEmailFunnel", trialEmailFunnel);
        resp.put("featureUsage", featureUsage);
        resp.put("users", actorRows);
        return resp;
    }

    /**
     * 单用户脱敏行为时间轴：只输出动作类型、模型/标签/订单状态与时间，不暴露任何聊天隐私原文。
     */
    public Map<String, Object> getUserTimeline(String userId, int limit) {
        int safeLimit = Math.max(10, Math.min(limit, 150));
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new IllegalArgumentException("用户不存在");
        }

        List<History> histories = safeList(historyMapper.selectList(
                new QueryWrapper<History>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT " + safeLimit)));
        List<ProfileChatHistory> profileChats = safeList(profileChatHistoryMapper.selectList(
                new QueryWrapper<ProfileChatHistory>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT " + safeLimit)));
        List<ReplyChatSession> sessions = safeList(replyChatSessionMapper.selectList(
                new QueryWrapper<ReplyChatSession>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT " + safeLimit)));
        List<PersonProfile> profiles = safeList(personProfileMapper.selectList(
                new QueryWrapper<PersonProfile>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT 50")));
        List<SavedPhrase> phrases = safeList(savedPhraseMapper.selectList(
                new QueryWrapper<SavedPhrase>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT 50")));
        List<ManualPaymentOrder> orders = safeList(orderMapper.selectList(
                new QueryWrapper<ManualPaymentOrder>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT 50")));
        List<ActivationCodeRedemption> redemptions = safeList(redemptionMapper.selectList(
                new QueryWrapper<ActivationCodeRedemption>().eq("user_id", userId).orderByDesc("redeemed_time").last("LIMIT 30")));
        List<TrialFunnelEvent> userTrialEvents = safeList(trialFunnelEventMapper.selectList(
                new QueryWrapper<TrialFunnelEvent>().eq("user_id", userId).orderByDesc("create_time").last("LIMIT 30")));

        List<TimelineRow> events = new ArrayList<>();
        if (user.getCreateTime() != null) {
            events.add(new TimelineRow(user.getCreateTime(), "ACCOUNT", "注册账号",
                    "初始等级：" + (user.getSubscriptionTier() == null ? "free" : user.getSubscriptionTier())));
        }
        for (TrialFunnelEvent ev : userTrialEvents) {
            if ("email_verified".equals(ev.getEventType())) {
                events.add(new TimelineRow(ev.getCreateTime(), "ACCOUNT", "绑邮箱领免费体验",
                        "入口：" + (ev.getTriggerSource() == null ? "工作台" : ev.getTriggerSource())));
            } else if ("trial_pro_used".equals(ev.getEventType())) {
                events.add(new TimelineRow(ev.getCreateTime(), "FEATURE", "使用免费 PRO 专家军师",
                        ev.getDetail() == null ? "0 点免费体验" : ev.getDetail()));
            } else if ("trial_vision_used".equals(ev.getEventType())) {
                events.add(new TimelineRow(ev.getCreateTime(), "FEATURE", "使用免费聊天截图识别",
                        ev.getDetail() == null ? "0 点免费体验" : ev.getDetail()));
            }
        }
        for (PersonProfile p : profiles) {
            String rel = p.getRelationship() != null && !p.getRelationship().isBlank() ? "关系：" + p.getRelationship() : "自定义人物档案";
            events.add(new TimelineRow(p.getCreateTime(), "FEATURE", "新建人物关系档案", rel));
        }
        for (History h : histories) {
            StringBuilder detail = new StringBuilder();
            if (h.getModelUsed() != null && !h.getModelUsed().isBlank()) detail.append("模型 ").append(h.getModelUsed());
            if (h.getChatImage() != null && !h.getChatImage().isBlank()) detail.append(detail.length() > 0 ? " · 含截图" : "含截图");
            if (h.getRoleBackground() != null && !h.getRoleBackground().isBlank()) {
                detail.append(detail.length() > 0 ? " · " : "").append(trim(h.getRoleBackground(), 18));
            }
            events.add(new TimelineRow(h.getCreateTime(), "REPLY", "生成高情商回复", detail.toString()));
        }
        for (ProfileChatHistory ph : profileChats) {
            String detail = ph.getModelUsed() != null && !ph.getModelUsed().isBlank() ? "模型 " + ph.getModelUsed() : "档案定向回复";
            events.add(new TimelineRow(ph.getCreateTime(), "REPLY", "关系档案回复", detail));
        }
        for (ReplyChatSession s : sessions) {
            String detail = String.format("对话 %d 轮 · 模式 %s",
                    Math.max(1, nvl(s.getTurnCount())),
                    s.getMode() == null ? "默认" : s.getMode());
            events.add(new TimelineRow(s.getCreateTime(), "REPLY", "开启多轮继续对话", detail));
        }
        for (SavedPhrase sp : phrases) {
            String detail = sp.getStyleLabel() != null && !sp.getStyleLabel().isBlank() ? "风格：" + sp.getStyleLabel() : "收藏至金句库";
            events.add(new TimelineRow(sp.getCreateTime(), "FEATURE", "收藏回复金句", detail));
        }
        for (ManualPaymentOrder o : orders) {
            LocalDateTime t = o.getIssuedTime() != null ? o.getIssuedTime()
                    : (o.getSubmittedTime() != null ? o.getSubmittedTime() : o.getCreateTime());
            String detail = String.format("%s 套餐 · ¥%.2f · 状态 %s",
                    o.getTier() == null ? "-" : o.getTier().toUpperCase(),
                    centsToYuan(nvl(o.getAmountCents())),
                    o.getStatus());
            events.add(new TimelineRow(t, "PAYMENT", "付费订单 " + o.getOrderNo(), detail));
        }
        for (ActivationCodeRedemption r : redemptions) {
            events.add(new TimelineRow(r.getRedeemedTime(), "PAYMENT", "兑换激活码生效", "已成功激活会员权益"));
        }

        events.sort((a, b) -> {
            if (a.time == null && b.time == null) return 0;
            if (a.time == null) return 1;
            if (b.time == null) return -1;
            return b.time.compareTo(a.time);
        });
        if (events.size() > safeLimit) {
            events = events.subList(0, safeLimit);
        }

        List<Map<String, Object>> eventDtos = events.stream().map(e -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("time", formatTime(e.time));
            m.put("category", e.category);
            m.put("label", e.label);
            m.put("detail", e.detail);
            return m;
        }).toList();

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("userId", user.getId());
        resp.put("username", user.getUsername());
        resp.put("email", user.getEmail());
        resp.put("subscriptionTier", user.getSubscriptionTier() == null ? "free" : user.getSubscriptionTier().toLowerCase());
        resp.put("replyCount", histories.size() + profileChats.size());
        resp.put("sessionCount", sessions.size());
        resp.put("profileCount", profiles.size());
        resp.put("savedPhraseCount", phrases.size());
        resp.put("orderCount", orders.size());
        resp.put("events", eventDtos);
        return resp;
    }

    private record FunnelRaw(String key, String label, int users) {}
    private record TimelineRow(LocalDateTime time, String category, String label, String detail) {}

    private List<Map<String, Object>> buildFunnelSteps(List<FunnelRaw> raw) {
        List<Map<String, Object>> list = new ArrayList<>();
        int top = raw.isEmpty() ? 0 : raw.get(0).users();
        int prev = top;
        for (int i = 0; i < raw.size(); i++) {
            FunnelRaw r = raw.get(i);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", r.key());
            m.put("label", r.label());
            m.put("users", r.users());
            m.put("rateFromTop", pct(r.users(), top));
            m.put("rateFromPrev", i == 0 ? 100.0 : pct(r.users(), prev));
            list.add(m);
            prev = r.users();
        }
        return list;
    }

    private Map<String, Object> featureItem(String key, String label, int users, int count) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("users", users);
        m.put("count", count);
        return m;
    }

    private void recordActivity(Map<String, LocalDateTime> latestMap, Map<String, Set<LocalDate>> datesMap,
                                String userId, LocalDateTime time) {
        if (userId == null || time == null) return;
        latestMap.merge(userId, time, (a, b) -> b.isAfter(a) ? b : a);
        datesMap.computeIfAbsent(userId, k -> new HashSet<>()).add(time.toLocalDate());
    }

    private static <T> List<T> safeList(List<T> list) {
        return list == null ? List.of() : list;
    }

    private static int nvl(Integer v) {
        return v == null ? 0 : v;
    }

    private static boolean inRange(LocalDateTime dt, LocalDate startDate, LocalDate today, boolean allTime) {
        if (allTime) return true;
        if (dt == null) return false;
        LocalDate d = dt.toLocalDate();
        return !d.isBefore(startDate) && !d.isAfter(today);
    }

    private static LocalDate toDate(LocalDateTime dt) {
        return dt == null ? null : dt.toLocalDate();
    }

    private static String formatTime(LocalDateTime dt) {
        return dt == null ? "-" : dt.format(TIME_FMT);
    }

    private static double pct(int num, int den) {
        if (den <= 0) return 0.0;
        return BigDecimal.valueOf(num * 100.0 / den).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static double centsToYuan(long cents) {
        return BigDecimal.valueOf(cents, 2).doubleValue();
    }

    private static String trim(String text, int max) {
        if (text == null) return "";
        String clean = text.replaceAll("\\s+", " ").trim();
        return clean.length() <= max ? clean : clean.substring(0, max - 1) + "…";
    }

    private static String formatGuestIp(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) return "未知游客";
        int idx = clientIp.lastIndexOf(':');
        if (idx > -1) {
            String tail = clientIp.substring(idx + 1);
            if ("anonymous".equals(tail) || tail.contains("-") || tail.contains("_") || tail.matches("^[a-zA-Z0-9]{16,}$")) {
                clientIp = clientIp.substring(0, idx);
            }
        }
        if ("0:0:0:0:0:0:0:1".equals(clientIp) || "127.0.0.1".equals(clientIp)) {
            return "localhost";
        }
        return clientIp;
    }
}
