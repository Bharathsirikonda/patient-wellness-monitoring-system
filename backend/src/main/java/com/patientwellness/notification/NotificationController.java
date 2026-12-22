package com.patientwellness.notification;

import com.patientwellness.patient.PatientProfileService;
import com.patientwellness.security.AccessControlService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    private final NotificationRepository repo;
    private final PatientProfileService patients;
    private final AccessControlService access;

    public NotificationController(NotificationRepository repo, PatientProfileService patients, AccessControlService access) {
        this.repo = repo;
        this.patients = patients;
        this.access = access;
    }

    @PreAuthorize("hasAnyRole('ADMIN','DOCTOR')")
    @PostMapping
    public ResponseEntity<PatientNotification> create(@Valid @RequestBody PatientNotification n) {
        if (n.getPatient() == null || n.getPatient().getPatientId() == null) {
            throw new IllegalArgumentException("patient.patientId is required");
        }
        n.setPatient(patients.get(n.getPatient().getPatientId()));
        n.setSentAt(n.getScheduledAt() == null ? LocalDateTime.now() : null);
        return ResponseEntity.status(201).body(repo.save(n));
    }

    @GetMapping
    public List<PatientNotification> list(@RequestParam(required = false) Long patientId, Authentication authentication) {
        boolean isCareTeam = authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN") || a.getAuthority().equals("ROLE_DOCTOR"));
        if (patientId == null && !isCareTeam) {
            throw new AccessDeniedException("A patient can only view their own notifications");
        }
        if (patientId != null && !access.canAccessPatient(patientId, authentication)) {
            throw new AccessDeniedException("You cannot view another patient's notifications");
        }
        boolean patientRole = authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_PATIENT"));
        if (patientRole) {
            return repo.findByPatientPatientIdAndAudienceAndSentAtIsNotNullOrderByCreatedAtDesc(patientId, "PATIENT");
        }
        return patientId == null
                ? repo.findAllByOrderByCreatedAtDesc()
                : repo.findByPatientPatientIdOrderByCreatedAtDesc(patientId);
    }

    @PatchMapping("/{id}/read")
    public PatientNotification markRead(@PathVariable Long id, Authentication authentication) {
        PatientNotification n = repo.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Notification not found"));
        if (!access.canAccessPatient(n.getPatient().getPatientId(), authentication)) {
            throw new AccessDeniedException("You cannot update another patient's notification");
        }
        if (authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_PATIENT"))
                && !"PATIENT".equals(n.getAudience())) {
            throw new AccessDeniedException("Patients cannot update provider notifications");
        }
        n.setRead(true);
        return repo.save(n);
    }
}
