package ai.adflow.api.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ai.adflow.api.meta.MetaGraphClient;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 지난 광고 가져오기와 고객사 진단 (기능 9·14, 정책서 14.3·27절). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(HistoryTest.Stubs.class)
class HistoryTest {

  /** 광고 둘, 성과 둘(하나는 광고 목록에 없다). 두 번째 페이지로 이어지는 길도 한 번 탄다. */
  static class StubGraph extends MetaGraphClient {
    static boolean fail = false;
    static final List<String> paths = new ArrayList<>();
    private final ObjectMapper om = new ObjectMapper();

    StubGraph() {
      super(new ObjectMapper(), "http://stub");
    }

    @Override
    public JsonNode get(String path) {
      paths.add(path);
      if (fail) throw new IllegalStateException("meta down");
      String body;
      if (path.contains("/ads?")) {
        body =
            "{\"data\":[{\"id\":\"1\",\"name\":\"여름\",\"start_time\":\"2026-06-01T00:00:00+0000\","
                + "\"creative\":{\"title\":\"여름 세일\",\"body\":\"지금 30%\",\"thumbnail_url\":\"http://i/1.png\"}}],"
                + "\"paging\":{\"next\":\"http://stub/page2\"}}";
      } else if (path.equals("http://stub/page2")) {
        body = "{\"data\":[{\"id\":\"2\",\"name\":\"가을\",\"creative\":{\"title\":\"가을 신상\"}}]}";
      } else {
        body =
            "{\"data\":[{\"ad_id\":\"1\",\"impressions\":\"1000\",\"clicks\":\"20\",\"ctr\":\"2.0\",\"spend\":\"15000\"},"
                + "{\"ad_id\":\"2\",\"impressions\":\"500\",\"clicks\":\"5\",\"ctr\":\"1.0\",\"spend\":\"4000\"},"
                + "{\"ad_id\":\"999\",\"impressions\":\"9\",\"clicks\":\"1\",\"ctr\":\"1\",\"spend\":\"1\"}]}";
      }
      return om.readTree(body);
    }
  }

  static class StubSuggester extends HypothesisSuggester {
    StubSuggester() {
      super(null);
    }

    @Override
    public List<Candidate> suggest(List<PastAd> ads) {
      return List.of(new Candidate("headline", "할인 문구가 더 클릭된다"));
    }
  }

  @TestConfiguration
  static class Stubs {
    @Bean
    @Primary
    MetaGraphClient stubGraph() {
      return new StubGraph();
    }

    @Bean
    @Primary
    HypothesisSuggester stubSuggester() {
      return new StubSuggester();
    }
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private HistoryImports imports;
  @Autowired private HistoryImportRepository importRepo;
  @Autowired private PastAdRepository adRepo;
  @Autowired private DiagnosisCleanup cleanup;

  private static RequestPostProcessor as(String email) {
    return jwt().jwt(j -> j.subject(email).claim("email", email)).authorities(new SimpleGrantedAuthority("ROLE_LEAD"));
  }

  private String workspace(String email) throws Exception {
    return com.jayway.jsonpath.JsonPath.read(
        mockMvc.perform(get("/me").with(as(email))).andReturn().getResponse().getContentAsString(), "$.workspaceId");
  }

  private String newClient(String email, String name) throws Exception {
    return com.jayway.jsonpath.JsonPath.read(
        mockMvc
            .perform(post("/clients").with(as(email)).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\"}"))
            .andReturn()
            .getResponse()
            .getContentAsString(),
        "$.id");
  }

  @Test
  void 광고와_성과를_합쳐_저장하고_성과가_없는_광고는_버린다() throws Exception {
    String ws = workspace("h1@example.com");
    StubGraph.fail = false;
    HistoryImport row = imports.create(ws, HistoryImport.BRAND, "bp_h1", "123456");
    imports.run(row.getId(), "tok");

    HistoryImport done = importRepo.findById(row.getId()).orElseThrow();
    assertThat(done.getStatus()).isEqualTo("done");
    assertThat(done.getProgress()).isEqualTo(100);
    assertThat(done.getAdCount()).isEqualTo(2);
    assertThat(done.getAdAccountId()).isEqualTo("act_123456");
    List<PastAd> saved = adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc("brand", "bp_h1", ws);
    assertThat(saved).extracting(PastAd::getHeadline).containsExactlyInAnyOrder("여름 세일", "가을 신상");
    assertThat(saved.stream().filter(a -> a.getAdId().equals("1")).findFirst().orElseThrow().getSpend()).isEqualTo(15000.0);
    assertThat(done.getCandidates()).contains("할인 문구가 더 클릭된다");

    // 다시 가져오면 광고가 겹쳐 쌓이지 않고 대체된다.
    HistoryImport again = imports.create(ws, HistoryImport.BRAND, "bp_h1", "123456");
    imports.run(again.getId(), "tok");
    assertThat(adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc("brand", "bp_h1", ws)).hasSize(2);
  }

  @Test
  void 가져오기가_실패하면_상태에_안내를_적는다() throws Exception {
    String ws = workspace("h2@example.com");
    StubGraph.fail = true;
    try {
      HistoryImport row = imports.create(ws, HistoryImport.BRAND, "bp_h2", "act_77777");
      imports.run(row.getId(), "tok");
      HistoryImport failed = importRepo.findById(row.getId()).orElseThrow();
      assertThat(failed.getStatus()).isEqualTo("failed");
      assertThat(failed.getError()).contains("다시 가져와 주세요");
    } finally {
      StubGraph.fail = false;
    }
  }

  @Test
  void 고객사_진단_파일을_올리고_내려받고_다른_워크스페이스는_볼_수_없다() throws Exception {
    String id = newClient("h3@example.com", "진단사");
    byte[] pdf = "진단서".getBytes();
    mockMvc
        .perform(post("/clients/" + id + "/diagnosis/files?name=진단서.pdf").with(as("h3@example.com")).contentType(MediaType.APPLICATION_OCTET_STREAM).content(pdf))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("진단서.pdf"))
        .andExpect(jsonPath("$.path").doesNotExist());

    String fileId =
        com.jayway.jsonpath.JsonPath.read(
            mockMvc.perform(get("/clients/" + id + "/diagnosis").with(as("h3@example.com"))).andExpect(jsonPath("$.files.length()").value(1)).andReturn().getResponse().getContentAsString(),
            "$.files[0].id");
    var res = mockMvc.perform(get("/clients/" + id + "/diagnosis/files/" + fileId).with(as("h3@example.com"))).andExpect(status().isOk()).andReturn().getResponse();
    assertThat(res.getContentAsByteArray()).isEqualTo(pdf);

    mockMvc.perform(get("/clients/" + id + "/diagnosis").with(as("h3other@example.com"))).andExpect(status().isNotFound());
    mockMvc
        .perform(post("/clients/" + id + "/diagnosis/files?name=a.pdf").with(as("h3@example.com")).contentType(MediaType.APPLICATION_OCTET_STREAM).content(new byte[0]))
        .andExpect(status().isBadRequest());
  }

  @Test
  void 광고_계정_번호가_이상하면_거절한다() throws Exception {
    String id = newClient("h4@example.com", "계정사");
    mockMvc
        .perform(post("/clients/" + id + "/diagnosis/import").with(as("h4@example.com")).contentType(MediaType.APPLICATION_JSON).content("{\"adAccountId\":\"abc\"}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void 계약하지_않은_고객사의_진단_데이터만_30일_뒤_지운다() throws Exception {
    String ws = workspace("h5@example.com");
    String lost = newClient("h5@example.com", "안한곳");
    String signed = newClient("h5@example.com", "계약곳");
    mockMvc.perform(post("/clients/" + signed + "/stage").with(as("h5@example.com")).contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"contract\"}")).andExpect(status().isOk());

    for (String clientId : List.of(lost, signed)) {
      HistoryImport row = imports.create(ws, HistoryImport.CLIENT, clientId, "123456");
      imports.run(row.getId(), "tok");
      row.setStartedAt(Instant.now().minusSeconds(31L * 24 * 3600).toString());
      importRepo.save(row);
    }
    cleanup.runOnce();

    assertThat(adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc("client", lost, ws)).isEmpty();
    assertThat(adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc("client", signed, ws)).isNotEmpty();
  }
}
