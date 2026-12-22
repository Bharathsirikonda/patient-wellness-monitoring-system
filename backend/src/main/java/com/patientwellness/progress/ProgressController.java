package com.patientwellness.progress;

import com.patientwellness.patient.PatientProfileService;
import com.patientwellness.plan.WellnessPlan;
import com.patientwellness.plan.WellnessPlanRepository;
import com.patientwellness.security.AccessControlService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/progress")
public class ProgressController {
    private final ProgressRepository repo;
    private final PatientProfileService patients;
    private final WellnessPlanRepository plans;
    private final AccessControlService access;

    public ProgressController(
            ProgressRepository repo,
            PatientProfileService patients,
            WellnessPlanRepository plans,
            AccessControlService access) {
        this.repo = repo;
        this.patients = patients;
        this.plans = plans;
        this.access = access;
    }

    @PostMapping
    public ResponseEntity<ProgressEntry> record(@Valid @RequestBody ProgressEntry e, Authentication authentication) {
        if (e.getPatient() == null || e.getPatient().getPatientId() == null
                || e.getPlan() == null || e.getPlan().getPlanId() == null) {
            throw new IllegalArgumentException("patient.patientId and plan.planId are required");
        }
        if (!access.canAccessPatient(e.getPatient().getPatientId(), authentication)) {
            throw new AccessDeniedException("You cannot update another patient's progress");
        }
        e.setPatient(patients.get(e.getPatient().getPatientId()));
        e.setPlan(plans.findById(e.getPlan().getPlanId())
                .filter(WellnessPlan::isActive)
                .orElseThrow(() -> new NoSuchElementException("Active plan not found")));
        if (!e.getPlan().getPatient().getPatientId().equals(e.getPatient().getPatientId())) {
            throw new IllegalArgumentException("The selected plan does not belong to this patient");
        }

        String requestedKey = (e.getActivityKey() != null && !e.getActivityKey().isBlank())
                ? e.getActivityKey()
                : slug(Optional.ofNullable(e.getActivityName()).orElse(""));

        String canonicalActivity = Arrays.stream(Optional.ofNullable(e.getPlan().getActivities()).orElse("").split(","))
                .map(String::trim)
                .filter(v -> !v.isEmpty())
                .filter(v -> slug(v).equals(requestedKey))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Activity is not part of the selected wellness plan"));

        e.setActivityKey(requestedKey);
        e.setActivityName(canonicalActivity);

        if (e.getEntryDate() == null) {
            e.setEntryDate(LocalDate.now());
        }
        if (e.getEntryDate().isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("Progress cannot be recorded for a future date");
        }
        if (e.getPlan().getStartDate() != null && e.getEntryDate().isBefore(e.getPlan().getStartDate())) {
            throw new IllegalArgumentException("Progress date is before the wellness plan start date");
        }
        if (e.getPlan().getEndDate() != null && e.getEntryDate().isAfter(e.getPlan().getEndDate())) {
            throw new IllegalArgumentException("Progress date is after the wellness plan end date");
        }

        ProgressEntry current = repo.findByPlanPlanIdAndActivityKeyAndEntryDate(
                e.getPlan().getPlanId(), e.getActivityKey(), e.getEntryDate()).orElse(null);
        if (current != null) {
            current.setCompleted(e.isCompleted());
            current.setNotes(e.getNotes());
            return ResponseEntity.ok(repo.save(current));
        }
        return ResponseEntity.status(201).body(repo.save(e));
    }

    @GetMapping
    public List<ProgressEntry> list(
            @RequestParam Long patientId,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            Authentication authentication) {
        if (!access.canAccessPatient(patientId, authentication)) {
            throw new AccessDeniedException("You cannot view another patient's progress");
        }
        LocalDate start = from == null ? LocalDate.now().minusDays(30) : from;
        LocalDate end = to == null ? LocalDate.now() : to;
        if (end.isBefore(start)) {
            throw new IllegalArgumentException("The end date cannot be before the start date");
        }
        return repo.findByPatientPatientIdAndEntryDateBetween(patientId, start, end);
    }

    @GetMapping("/summary/{patientId}")
    public Map<String, Object> summary(
            @PathVariable Long patientId,
            @RequestParam(defaultValue = "30") int days,
            Authentication authentication) {
        if (!access.canAccessPatient(patientId, authentication)) {
            throw new AccessDeniedException("You cannot view another patient's progress");
        }
        LocalDate to = LocalDate.now();
        LocalDate from = to.minusDays(Math.max(1, Math.min(days, 365)) - 1);
        long total = repo.countByPatientPatientIdAndEntryDateBetween(patientId, from, to);
        long done = repo.countByPatientPatientIdAndEntryDateBetweenAndCompletedTrue(patientId, from, to);
        return Map.of(
                "patientId", patientId,
                "from", from,
                "to", to,
                "totalActivities", total,
                "completedActivities", done,
                "completionRate", total == 0 ? 0 : Math.round(done * 1000.0 / total) / 10.0);
    }

    private String slug(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }
}
