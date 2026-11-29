package ai.adflow.api.history;

import ai.adflow.api.connection.MetaConnectionRepository;
import ai.adflow.api.meta.MetaGraphClient;
import ai.adflow.api.workspace.Member;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Meta 광고 계정에서 최근 12개월 광고와 성과를 읽어 "과거 기록"으로 저장한다 (기능 9, 정책서 14.3).
 *
 * <p>브랜드(계약 후)와 고객사(계약 전 진단) 둘 다 쓴다 — scopeType 이 다르다. 광고 계정을 처음 연결할
 * 때 자동으로 시작하는 코드는 연결 쪽에서 {@link #startForBrand} 를 부르면 된다.
 */
@Service
public class HistoryImports {

  private static final Logger log = LoggerFactory.getLogger(HistoryImports.class);

  static final int MONTHS = 12;
  // shortcut: 페이지를 50번까지만 따라간다(약 1만 개). 더 큰 계정은 잘린다. 큰 계정을 받게 되면 기간을 쪼갠다.
  private static final int MAX_PAGES = 50;

  private final MetaConnectionRepository metaTokens;
  private final MetaGraphClient graph;
  private final HypothesisSuggester suggester;
  private final PastAdRepository ads;
  private final HistoryImportRepository imports;
  private final TransactionTemplate tx;
  private final ObjectMapper json;
  private final Clock clock;
  private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
    Thread t = new Thread(r, "history-import");
    t.setDaemon(true);
    return t;
  });

  public HistoryImports(
      MetaConnectionRepository metaTokens,
      MetaGraphClient graph,
      HypothesisSuggester suggester,
      PastAdRepository ads,
      HistoryImportRepository imports,
      TransactionTemplate tx,
      ObjectMapper json,
      Clock clock) {
    this.metaTokens = metaTokens;
    this.graph = graph;
    this.suggester = suggester;
    this.ads = ads;
    this.imports = imports;
    this.tx = tx;
    this.json = json;
    this.clock = clock;
  }

  /**
   * 브랜드에 광고 계정을 처음 연결할 때 연결 코드가 부른다. 이미 가져오는 중이면 새로 시작하지 않는다.
   * 토큰은 연결한 직원의 Meta 토큰이다(서버가 따로 들고 있지 않다).
   */
  public HistoryImport startForBrand(String workspaceId, String brandProfileId, String adAccountId, String token) {
    return start(workspaceId, HistoryImport.BRAND, brandProfileId, adAccountId, token);
  }

  /** 서버는 직원의 Meta 토큰만 들고 있다. 없으면 다시 로그인해 연결하게 안내한다. */
  public String tokenOf(Member me) {
    return metaTokens
        .findById(me.getEmail())
        .map(c -> c.getAccessToken())
        .filter(t -> t != null && !t.isBlank())
        .orElseThrow(
            () ->
                new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Meta 계정이 연결되어 있지 않아요. Meta 로 다시 로그인한 뒤 가져와 주세요."));
  }

  /** 기록 한 줄을 만들고 뒤에서 가져온다. 사람이 "다시 가져오기"를 눌러도 같은 길이다. */
  public HistoryImport start(String ownerKey, String scopeType, String scopeId, String adAccountId, String token) {
    HistoryImport running =
        imports.findFirstByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(scopeType, scopeId, ownerKey)
            .filter(i -> HistoryImport.RUNNING.equals(i.getStatus()))
            .orElse(null);
    if (running != null) return running;

    HistoryImport row = create(ownerKey, scopeType, scopeId, adAccountId);
    worker.execute(() -> run(row.getId(), token));
    return row;
  }

  HistoryImport create(String ownerKey, String scopeType, String scopeId, String adAccountId) {
    HistoryImport row = new HistoryImport();
    row.setId("hi_" + UUID.randomUUID());
    row.setOwnerKey(ownerKey);
    row.setScopeType(scopeType);
    row.setScopeId(scopeId);
    row.setAdAccountId(adAccountId.startsWith("act_") ? adAccountId : "act_" + adAccountId);
    row.setStatus(HistoryImport.RUNNING);
    row.setProgress(0);
    row.setStartedAt(clock.instant().toString());
    row.setUpdatedAt(clock.instant());
    return imports.save(row);
  }

  /** 동기로 끝까지 돈다. 실패는 상태에 적고 던지지 않는다 — 뒤에서 도는 일이라 받을 사람이 없다. */
  void run(String importId, String token) {
    HistoryImport row = imports.findById(importId).orElseThrow();
    try {
      LocalDate until = LocalDate.now(clock.withZone(ZoneOffset.UTC));
      LocalDate since = until.minusMonths(MONTHS);

      Map<String, JsonNode> adInfo = readAds(row.getAdAccountId(), token, since);
      progress(row, 40);
      List<JsonNode> insights = readInsights(row.getAdAccountId(), token, since, until);
      progress(row, 70);

      List<PastAd> built = new ArrayList<>();
      for (JsonNode r : insights) {
        JsonNode info = adInfo.get(r.path("ad_id").asString(""));
        if (info != null) built.add(toPastAd(row, info, r));
      }
      List<HypothesisSuggester.Candidate> candidates = suggester.suggest(built);

      tx.executeWithoutResult(
          s -> {
            // 다시 가져오면 옛 광고는 새 것으로 대체한다.
            ads.deleteByScopeTypeAndScopeId(row.getScopeType(), row.getScopeId());
            ads.saveAll(built);
          });
      row.setAdCount(built.size());
      row.setCandidates(json.writeValueAsString(candidates));
      row.setStatus(HistoryImport.DONE);
      row.setProgress(100);
      row.setFinishedAt(clock.instant().toString());
    } catch (RuntimeException e) {
      log.warn("지난 광고를 가져오지 못했어요 ({}): {}", importId, e.getMessage());
      row.setStatus(HistoryImport.FAILED);
      row.setError("지난 광고를 가져오지 못했어요. Meta 연결과 광고 계정 권한을 확인한 뒤 다시 가져와 주세요.");
      row.setFinishedAt(clock.instant().toString());
    }
    row.setUpdatedAt(clock.instant());
    imports.save(row);
  }

  private void progress(HistoryImport row, int value) {
    row.setProgress(value);
    row.setUpdatedAt(clock.instant());
    imports.save(row);
  }

  private Map<String, JsonNode> readAds(String account, String token, LocalDate since) {
    String filtering =
        enc("[{\"field\":\"updated_time\",\"operator\":\"GREATER_THAN\",\"value\":"
            + since.atStartOfDay().toEpochSecond(ZoneOffset.UTC) + "}]");
    Map<String, JsonNode> out = new HashMap<>();
    String path =
        "/" + account + "/ads?fields=id,name,start_time,stop_time,creative{title,body,image_url,thumbnail_url}"
            + "&limit=200&filtering=" + filtering + "&access_token=" + token;
    for (JsonNode n : pages(path)) out.put(n.path("id").asString(""), n);
    return out;
  }

  private List<JsonNode> readInsights(String account, String token, LocalDate since, LocalDate until) {
    String range = enc("{\"since\":\"" + since + "\",\"until\":\"" + until + "\"}");
    return pages(
        "/" + account + "/insights?level=ad&fields=ad_id,impressions,clicks,ctr,spend&limit=500&time_range="
            + range + "&access_token=" + token);
  }

  private List<JsonNode> pages(String firstPath) {
    List<JsonNode> out = new ArrayList<>();
    String next = firstPath;
    for (int i = 0; i < MAX_PAGES && next != null; i++) {
      JsonNode page = graph.get(next);
      JsonNode data = page.get("data");
      if (data != null && data.isArray()) data.forEach(out::add);
      JsonNode n = page.path("paging").get("next");
      next = n == null || n.isNull() ? null : n.asString();
    }
    return out;
  }

  private PastAd toPastAd(HistoryImport row, JsonNode info, JsonNode r) {
    PastAd a = new PastAd();
    a.setId("pa_" + UUID.randomUUID());
    a.setOwnerKey(row.getOwnerKey());
    a.setUpdatedAt(clock.instant());
    a.setScopeType(row.getScopeType());
    a.setScopeId(row.getScopeId());
    a.setImportId(row.getId());
    a.setAdId(info.path("id").asString(""));
    a.setName(info.path("name").asString(null));
    JsonNode c = info.path("creative");
    a.setHeadline(c.path("title").asString(null));
    a.setPrimaryText(c.path("body").asString(null));
    String image = c.path("image_url").asString(null);
    a.setImageUrl(image != null ? image : c.path("thumbnail_url").asString(null));
    a.setStartedAt(info.path("start_time").asString(null));
    a.setEndedAt(info.path("stop_time").asString(null));
    a.setSpend(num(r, "spend"));
    a.setCtr(num(r, "ctr"));
    a.setImpressions((int) Math.round(num(r, "impressions")));
    a.setClicks((int) Math.round(num(r, "clicks")));
    return a;
  }

  /** Meta 는 숫자를 글자로 준다. */
  private static double num(JsonNode r, String key) {
    try {
      return Double.parseDouble(r.path(key).asString("0"));
    } catch (NumberFormatException e) {
      return 0;
    }
  }

  private static String enc(String s) {
    return URLEncoder.encode(s, StandardCharsets.UTF_8);
  }
}
