package com.patientwellness.patient;

import com.patientwellness.security.UserAccount;
import com.patientwellness.security.UserAccountRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;

@Service
public class PatientProfileService {
    private final PatientProfileRepository repo;
    private final UserAccountRepository users;

    public PatientProfileService(PatientProfileRepository repo, UserAccountRepository users) {
        this.repo = repo;
        this.users = users;
    }

    @Transactional
    public PatientProfile register(PatientProfile patient) {
        patient.setEmail(patient.getEmail().trim().toLowerCase(Locale.ROOT));
        if (repo.findByEmailIgnoreCase(patient.getEmail()).isPresent()) {
            throw new IllegalArgumentException("A patient with this email already exists");
        }
        if (users.findByEmailIgnoreCase(patient.getEmail()).isPresent()) {
            throw new IllegalArgumentException("This email is already used by a healthcare team account");
        }
        return repo.save(patient);
    }

    public List<PatientProfile> getAll() {
        return repo.findByActiveTrueOrderByCreatedAtDesc();
    }

    public PatientProfile get(Long id) {
        return repo.findById(id).filter(PatientProfile::isActive)
                .orElseThrow(() -> new NoSuchElementException("Patient not found: " + id));
    }

    @Transactional
    public PatientProfile update(Long id, PatientProfile input) {
        PatientProfile patient = get(id);
        String oldEmail = patient.getEmail();
        String newEmail = input.getEmail().trim().toLowerCase(Locale.ROOT);

        repo.findByEmailIgnoreCase(newEmail)
                .filter(existing -> !existing.getPatientId().equals(id))
                .ifPresent(existing -> { throw new IllegalArgumentException("Another patient already uses this email"); });

        UserAccount linkedAccount = users.findByEmailIgnoreCase(oldEmail).orElse(null);
        UserAccount conflictingAccount = users.findByEmailIgnoreCase(newEmail).orElse(null);
        if (conflictingAccount != null && (linkedAccount == null || !conflictingAccount.getId().equals(linkedAccount.getId()))) {
            throw new IllegalArgumentException("Another account already uses this email");
        }

        patient.setName(input.getName());
        patient.setAge(input.getAge());
        patient.setEmail(newEmail);
        patient.setPhone(input.getPhone());
        patient.setAddress(input.getAddress());
        patient.setMedicalHistory(input.getMedicalHistory());
        patient.setAllergies(input.getAllergies());
        patient.setCurrentMedications(input.getCurrentMedications());
        patient.setDateOfBirth(input.getDateOfBirth());
        patient.setGender(input.getGender());
        patient.setEmergencyContact(input.getEmergencyContact());

        if (linkedAccount != null) {
            linkedAccount.setEmail(newEmail);
            linkedAccount.setFullName(input.getName());
            users.save(linkedAccount);
        }
        return repo.save(patient);
    }

    @Transactional
    public void deactivate(Long id) {
        PatientProfile patient = get(id);
        patient.setActive(false);
        repo.save(patient);
        users.findByEmailIgnoreCase(patient.getEmail()).ifPresent(account -> {
            account.setEnabled(false);
            users.save(account);
        });
    }
}
