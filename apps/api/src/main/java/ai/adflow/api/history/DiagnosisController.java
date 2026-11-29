package ai.adflow.api.history;

import ai.adflow.api.client.Client;
import ai.adflow.api.storage.FileStore;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.Workspaces;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

/**
 * 고객사 상세의 진단 탭 (기능 14·9). 계약 전 고객사의 광고 계정에서 지난 광고를 가져오고, 직원이 쓴 진단서 파일을
 * 올린다. 계약하지 않으면 가져온 광고 데이터는 30일 뒤 지운다 ({@link DiagnosisCleanup}).
 */
@RestController
@RequestMapping("/clients/{clientId}/diagnosis")
public class DiagnosisController {

  public record DiagnosisView(HistoryView history, List<DiagnosisFile> files) {}

  public record ImportRequest(String adAccountId) {}

  static final String BUCKET = "reference-materials";
  static final long MAX_BYTES = 10L * 1024 * 1024;
  private static final Pattern EXT = Pattern.compile("\\.([A-Za-z0-9]{1,8})$");

  private final HistoryImports imports;
  private final HistoryImportRepository importRepo;
  private final PastAdRepository adRepo;
  private final DiagnosisFileRepository fileRepo;
  private final FileStore store;
  private final EntityManager em;
  private final Workspaces workspaces;
  private final ObjectMapper json;
  private final Clock clock;

  public DiagnosisController(
      HistoryImports imports,
      HistoryImportRepository importRepo,
      PastAdRepository adRepo,
      DiagnosisFileRepository fileRepo,
      FileStore store,
      EntityManager em,
      Workspaces workspaces,
      ObjectMapper json,
      Clock clock) {
    this.imports = imports;
    this.importRepo = importRepo;
    this.adRepo = adRepo;
    this.fileRepo = fileRepo;
    this.store = store;
    this.em = em;
    this.workspaces = workspaces;
    this.json = json;
    this.clock = clock;
  }

  @GetMapping
  public DiagnosisView get(@AuthenticationPrincipal Jwt jwt, @PathVariable String clientId) {
    String ws = ownedClient(workspaces.idOf(jwt), clientId);
    return new DiagnosisView(
        HistoryView.of(
            importRepo
                .findFirstByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(HistoryImport.CLIENT, clientId, ws)
                .orElse(null),
            adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(HistoryImport.CLIENT, clientId, ws),
            json),
        fileRepo.findByClientIdAndOwnerKeyOrderByUploadedAtDesc(clientId, ws));
  }

  /** "진단용으로 가져오기". 고객사 광고 계정 번호는 직원이 적는다(계약 전이라 연결된 브랜드가 없다). */
  @PostMapping("/import")
  public HistoryImport start(
      @AuthenticationPrincipal Jwt jwt, @PathVariable String clientId, @RequestBody ImportRequest body) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = ownedClient(me.getWorkspaceId(), clientId);
    String account = body.adAccountId() == null ? "" : body.adAccountId().trim();
    if (!account.matches("(act_)?[0-9]{5,25}")) {
      throw bad("광고 계정 번호를 숫자로 적어 주세요. 예: act_1234567890");
    }
    return imports.start(ws, HistoryImport.CLIENT, clientId, account, imports.tokenOf(me));
  }

  /** 진단서 파일 한 개를 올린다. 본문은 그대로 받는다(요청 바디가 곧 파일). */
  @PostMapping("/files")
  public DiagnosisFile upload(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable String clientId,
      @RequestParam("name") String name,
      @RequestBody byte[] bytes) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = ownedClient(me.getWorkspaceId(), clientId);
    if (name == null || name.isBlank() || name.length() > 200) throw bad("파일 이름을 확인해 주세요.");
    if (bytes.length == 0) throw bad("빈 파일이에요. 다른 파일을 올려 주세요.");
    if (bytes.length > MAX_BYTES) throw bad("파일이 10MB 를 넘어요. 더 작은 파일로 올려 주세요.");

    String id = "df_" + UUID.randomUUID();
    Matcher ext = EXT.matcher(name);
    String path = store.relativePath(BUCKET, clientId, id + (ext.find() ? "." + ext.group(1).toLowerCase() : ""));
    store.save(path, bytes);

    DiagnosisFile f = new DiagnosisFile();
    f.setId(id);
    f.setOwnerKey(ws);
    f.setUpdatedAt(clock.instant());
    f.setClientId(clientId);
    f.setName(name.trim());
    f.setPath(path);
    f.setSize((long) bytes.length);
    f.setUploadedBy(me.getEmail());
    f.setUploadedAt(clock.instant().toString());
    return fileRepo.save(f);
  }

  @GetMapping("/files/{fileId}")
  public ResponseEntity<byte[]> download(
      @AuthenticationPrincipal Jwt jwt, @PathVariable String clientId, @PathVariable String fileId) {
    String ws = ownedClient(workspaces.idOf(jwt), clientId);
    DiagnosisFile f =
        fileRepo
            .findById(fileId)
            .filter(x -> x.getClientId().equals(clientId) && ws.equals(x.getOwnerKey()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "파일을 찾지 못했어요."));
    byte[] bytes =
        store.read(f.getPath()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "파일을 찾지 못했어요."));
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_OCTET_STREAM)
        .header("Content-Disposition", "attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(f.getName(), java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20"))
        .body(bytes);
  }

  /** ClientRepository 는 client 패키지 안에서만 보여서 엔티티 매니저로 소유를 확인한다. */
  private String ownedClient(String ws, String clientId) {
    Client c = em.find(Client.class, clientId);
    if (c == null || !ws.equals(c.getOwnerKey())) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "고객사를 찾지 못했어요.");
    }
    return ws;
  }

  private static ResponseStatusException bad(String m) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
  }
}
