package com.patientwellness.report;

import com.patientwellness.patient.PatientProfile;
import com.patientwellness.patient.PatientProfileService;
import com.patientwellness.progress.ProgressRepository;
import com.patientwellness.security.AccessControlService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {
    private final ReportRepository reports;
    private final PatientProfileService patients;
    private final ProgressRepository progress;
    private final AccessControlService access;

    public ReportController(
            ReportRepository reports,
            PatientProfileService patients,
            ProgressRepository progress,
            AccessControlService access) {
        this.reports = reports;
        this.patients = patients;
        this.progress = progress;
        this.access = access;
    }

    @PreAuthorize("hasAnyRole('ADMIN','DOCTOR')")
    @PostMapping("/generate/{patientId}")
    public ResponseEntity<WellnessReport> generate(
            @PathVariable Long patientId,
            @RequestParam(defaultValue = "MONTHLY") String period,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate) {
        if (!period.equalsIgnoreCase("WEEKLY") && !period.equalsIgnoreCase("MONTHLY") && !period.equalsIgnoreCase("CUSTOM")) {
            throw new IllegalArgumentException("period must be WEEKLY, MONTHLY, or CUSTOM");
        }
        PatientProfile p = patients.get(patientId);
        LocalDate to = toDate != null ? toDate : LocalDate.now();
        LocalDate from;
        if (fromDate != null) {
            from = fromDate;
        } else if (period.equalsIgnoreCase("WEEKLY")) {
            from = to.minusDays(6);
        } else {
            from = to.minusDays(29);
        }
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("toDate cannot be before fromDate");
        }

        long total = progress.countByPatientPatientIdAndEntryDateBetween(patientId, from, to);
        long done = progress.countByPatientPatientIdAndEntryDateBetweenAndCompletedTrue(patientId, from, to);
        WellnessReport r = new WellnessReport();
        r.setPatient(p);
        r.setPeriod(period.toUpperCase());
        r.setFromDate(from);
        r.setToDate(to);
        r.setTotalActivities(total);
        r.setCompletedActivities(done);
        r.setCompletionRate(total == 0 ? 0 : Math.round(done * 1000.0 / total) / 10.0);
        r.setSummary(total == 0
                ? "No activity records were available for this period."
                : "Patient completed " + done + " of " + total + " recorded activities (" + r.getCompletionRate() + "%).");
        return ResponseEntity.status(201).body(reports.save(r));
    }

    @GetMapping
    public List<WellnessReport> list(@RequestParam Long patientId, Authentication authentication) {
        if (!access.canAccessPatient(patientId, authentication)) {
            throw new AccessDeniedException("You cannot view another patient's reports");
        }
        return reports.findByPatientPatientIdOrderByGeneratedAtDesc(patientId);
    }

    @GetMapping("/{id}")
    public WellnessReport get(@PathVariable Long id, Authentication authentication) {
        WellnessReport r = reports.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Report not found"));
        if (!access.canAccessPatient(r.getPatient().getPatientId(), authentication)) {
            throw new AccessDeniedException("You cannot view another patient's report");
        }
        return r;
    }
}
