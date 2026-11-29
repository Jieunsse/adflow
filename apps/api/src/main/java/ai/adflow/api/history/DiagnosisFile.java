package ai.adflow.api.history;

import ai.adflow.api.store.OwnerScoped;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 고객사에 올린 진단서 파일 (기능 14 진단 탭). 파일 본문은 FileStore 에 있고 여기는 이름·경로만 둔다. */
@Entity
@Table(name = "diagnosis_files")
public class DiagnosisFile extends OwnerScoped {

  @Column(name = "client_id", nullable = false)
  private String clientId;

  @Column(nullable = false)
  private String name;

  @JsonIgnore
  @Column(nullable = false, length = 500)
  private String path;

  @Column(nullable = false)
  private Long size;

  @Column(name = "uploaded_by", nullable = false)
  private String uploadedBy;

  @Column(name = "uploaded_at", nullable = false)
  private String uploadedAt;

  public String getClientId() { return clientId; }
  public void setClientId(String v) { this.clientId = v; }
  public String getName() { return name; }
  public void setName(String v) { this.name = v; }
  public String getPath() { return path; }
  public void setPath(String v) { this.path = v; }
  public Long getSize() { return size; }
  public void setSize(Long v) { this.size = v; }
  public String getUploadedBy() { return uploadedBy; }
  public void setUploadedBy(String v) { this.uploadedBy = v; }
  public String getUploadedAt() { return uploadedAt; }
  public void setUploadedAt(String v) { this.uploadedAt = v; }
}
