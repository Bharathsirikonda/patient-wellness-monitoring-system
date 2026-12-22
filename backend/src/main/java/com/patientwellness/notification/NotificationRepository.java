package com.patientwellness.notification;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface NotificationRepository extends JpaRepository<PatientNotification, Long> {
    List<PatientNotification> findAllByOrderByCreatedAtDesc();

    List<PatientNotification> findByPatientPatientIdOrderByCreatedAtDesc(Long patientId);

    List<PatientNotification> findByPatientPatientIdAndAudienceOrderByCreatedAtDesc(Long patientId, String audience);

    List<PatientNotification> findByPatientPatientIdAndAudienceAndSentAtIsNotNullOrderByCreatedAtDesc(Long patientId, String audience);

    List<PatientNotification> findByReadFalseOrderByCreatedAtDesc();

    List<PatientNotification> findBySentAtIsNullAndScheduledAtLessThanEqual(LocalDateTime now);

    boolean existsByPatientPatientIdAndTypeAndMessageAndCreatedAtBetween(
            Long patientId, String type, String message, LocalDateTime from, LocalDateTime to);
}
