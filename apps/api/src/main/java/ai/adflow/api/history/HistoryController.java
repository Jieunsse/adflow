package ai.adflow.api.history;

import ai.adflow.api.brand.BrandConnectionRepository;
import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.Workspaces;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

/** 브랜드의 과거 기록 (기능 9, 화면 9-1). 가져오기는 사람이 누를 때만 다시 한다. */
@RestController
@RequestMapping("/history")
public class HistoryController {

  public record ImportRequest(String brandProfileId) {}

  private final HistoryImports imports;
  private final HistoryImportRepository importRepo;
  private final PastAdRepository adRepo;
  private final BrandProfileRepository profiles;
  private final BrandConnectionRepository connections;
  private final Workspaces workspaces;
  private final ObjectMapper json;

  public HistoryController(
      HistoryImports imports,
      HistoryImportRepository importRepo,
      PastAdRepository adRepo,
      BrandProfileRepository profiles,
      BrandConnectionRepository connections,
      Workspaces workspaces,
      ObjectMapper json) {
    this.imports = imports;
    this.importRepo = importRepo;
    this.adRepo = adRepo;
    this.profiles = profiles;
    this.connections = connections;
    this.workspaces = workspaces;
    this.json = json;
  }

  @GetMapping
  public HistoryView get(@AuthenticationPrincipal Jwt jwt, @RequestParam("brandProfileId") String brandProfileId) {
    String ws = ownedBrand(workspaces.idOf(jwt), brandProfileId);
    return HistoryView.of(
        importRepo
            .findFirstByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(HistoryImport.BRAND, brandProfileId, ws)
            .orElse(null),
        adRepo.findByScopeTypeAndScopeIdAndOwnerKeyOrderByStartedAtDesc(HistoryImport.BRAND, brandProfileId, ws),
        json);
  }

  @PostMapping("/import")
  public HistoryImport start(@AuthenticationPrincipal Jwt jwt, @RequestBody ImportRequest body) {
    Member me = workspaces.current(jwt.getSubject());
    String ws = ownedBrand(me.getWorkspaceId(), body.brandProfileId());
    String account =
        connections
            .findById(body.brandProfileId())
            .map(c -> c.getAdAccountId())
            .orElseThrow(() -> bad("이 브랜드에 광고 계정이 연결되어 있지 않아요. 브랜드 설정에서 광고 계정을 먼저 연결해 주세요."));
    return imports.start(ws, HistoryImport.BRAND, body.brandProfileId(), account, imports.tokenOf(me));
  }

  private String ownedBrand(String ws, String brandProfileId) {
    boolean mine =
        brandProfileId != null
            && profiles.findById(brandProfileId).map(b -> ws.equals(b.getOwnerKey())).orElse(false);
    if (!mine) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "브랜드를 찾지 못했어요.");
    return ws;
  }

  private static ResponseStatusException bad(String m) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
  }
}
