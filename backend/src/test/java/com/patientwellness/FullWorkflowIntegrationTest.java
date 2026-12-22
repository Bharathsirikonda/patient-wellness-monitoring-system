package com.patientwellness;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.patientwellness.notification.NotificationRepository;
import com.patientwellness.notification.NotificationScheduler;
import com.patientwellness.notification.PatientNotification;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "app.bootstrap.admin-email=admin@wellness-test.local",
        "app.bootstrap.admin-password=AdminStrongPass123!",
        "app.jwt.secret=test-jwt-secret-key-at-least-32-characters-long-12345"
})
class FullWorkflowIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper mapper;

    @Autowired
    NotificationScheduler notificationScheduler;

    @Autowired
    NotificationRepository notificationRepository;

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult result = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();
        return mapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test
    void completeEndToEndWorkflowAndNegativeSecurityChecks() throws Exception {
        // 0. Public health endpoint
        mvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        // Negative: Unauthenticated access blocked
        mvc.perform(get("/api/v1/patients")).andExpect(status().isUnauthorized());
        // Negative: Invalid/tampered JWT rejected
        mvc.perform(get("/api/v1/patients").header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // 1. Admin logs in
        String adminToken = loginAndGetToken("admin@wellness-test.local", "AdminStrongPass123!");

        // Negative: Invalid credentials
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", "admin@wellness-test.local", "password", "WrongPassword123"))))
                .andExpect(status().isBadRequest());

        // 2. Admin creates a doctor account
        mvc.perform(post("/api/v1/admin/users/doctors")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Dr. Maya Rao",
                                "email", "doctor.maya@wellness-test.local",
                                "password", "DoctorPass1234!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("DOCTOR"));

        // 3. Doctor logs in
        String doctorToken = loginAndGetToken("doctor.maya@wellness-test.local", "DoctorPass1234!");

        // Negative: Doctor attempting admin-only operations -> 403
        mvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/users/doctors")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Other Doc",
                                "email", "other.doc@wellness-test.local",
                                "password", "DoctorPass1234!"))))
                .andExpect(status().isForbidden());

        // 4. Doctor registers Patient 1 and Patient 2
        MvcResult p1Res = mvc.perform(post("/api/v1/patients")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Aarav Sharma",
                                "age", 34,
                                "email", "aarav.sharma@wellness-test.local",
                                "phone", "+91-9800000001",
                                "address", "Hyderabad",
                                "gender", "Male",
                                "emergencyContact", "Priya Sharma (+91-9800000002)",
                                "allergies", "Peanuts",
                                "currentMedications", "Vitamin D3",
                                "medicalHistory", "Mild hypertension"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.patientId").isNumber())
                .andReturn();
        long patient1Id = mapper.readTree(p1Res.getResponse().getContentAsString()).get("patientId").asLong();

        MvcResult p2Res = mvc.perform(post("/api/v1/patients")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Neha Verma",
                                "age", 29,
                                "email", "neha.verma@wellness-test.local"))))
                .andExpect(status().isCreated())
                .andReturn();
        long patient2Id = mapper.readTree(p2Res.getResponse().getContentAsString()).get("patientId").asLong();

        // Negative: Duplicate email registration by doctor
        mvc.perform(post("/api/v1/patients")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Dup",
                                "age", 40,
                                "email", "aarav.sharma@wellness-test.local"))))
                .andExpect(status().isBadRequest());

        // Negative: Invalid request data (blank name, invalid email)
        mvc.perform(post("/api/v1/patients")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("name", "", "email", "not-an-email"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("VALIDATION_FAILED"));

        // 5. Patient 1 activates their account (links to existing profile)
        mvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Aarav Sharma",
                                "email", "aarav.sharma@wellness-test.local",
                                "password", "PatientPass123!",
                                "age", 34,
                                "phone", "+91-9800000001"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.patientId").value(patient1Id));

        // Negative: Duplicate self-registration
        mvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Aarav",
                                "email", "aarav.sharma@wellness-test.local",
                                "password", "PatientPass123!"))))
                .andExpect(status().isBadRequest());

        // 6. Patient 1 logs in
        String patient1Token = loginAndGetToken("aarav.sharma@wellness-test.local", "PatientPass123!");

        // 7. Patient 1 retrieves and updates their own profile
        mvc.perform(get("/api/v1/patients/" + patient1Id)
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allergies").value("Peanuts"));

        mvc.perform(put("/api/v1/patients/" + patient1Id)
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "name", "Aarav Sharma",
                                "age", 35,
                                "email", "aarav.sharma@wellness-test.local",
                                "phone", "+91-9800000099",
                                "allergies", "Peanuts, Dust",
                                "currentMedications", "Vitamin D3, Omega-3"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.age").value(35))
                .andExpect(jsonPath("$.allergies").value("Peanuts, Dust"));

        // Negative: Patient 1 cannot access Patient 2's profile
        mvc.perform(get("/api/v1/patients/" + patient2Id)
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isForbidden());

        // 8. Doctor creates a wellness plan for Patient 1
        LocalDate start = LocalDate.now().minusDays(3);
        LocalDate end = LocalDate.now().plusDays(14);

        // Negative: endDate before startDate rejected
        mvc.perform(post("/api/v1/plans")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "planName", "Invalid Date Plan",
                                "activities", "Walk 20 min",
                                "startDate", LocalDate.now().toString(),
                                "endDate", LocalDate.now().minusDays(2).toString(),
                                "patient", Map.of("patientId", patient1Id)))))
                .andExpect(status().isBadRequest());

        MvcResult planRes = mvc.perform(post("/api/v1/plans")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "planName", "Cardio & Hydration Plan",
                                "description", "Daily walking and hydration routine",
                                "category", "EXERCISE",
                                "activities", "Walk 30 minutes, Drink 8 glasses of water",
                                "startDate", start.toString(),
                                "endDate", end.toString(),
                                "patient", Map.of("patientId", patient1Id)))))
                .andExpect(status().isCreated())
                .andReturn();
        long plan1Id = mapper.readTree(planRes.getResponse().getContentAsString()).get("planId").asLong();

        // 9. Doctor updates the plan
        mvc.perform(put("/api/v1/plans/" + plan1Id)
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "planName", "Cardio & Hydration Plan v2",
                                "description", "Updated walking and hydration routine",
                                "category", "EXERCISE",
                                "activities", "Walk 30 minutes, Drink 8 glasses of water",
                                "startDate", start.toString(),
                                "endDate", end.toString(),
                                "patient", Map.of("patientId", patient1Id)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.planName").value("Cardio & Hydration Plan v2"));

        // 10. Patient 1 views their assigned plan
        mvc.perform(get("/api/v1/plans").param("patientId", String.valueOf(patient1Id))
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].planId").value(plan1Id));

        // Negative: Patient 1 cannot view Patient 2's plans
        mvc.perform(get("/api/v1/plans").param("patientId", String.valueOf(patient2Id))
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isForbidden());

        // 11. Patient 1 completes daily activities + duplicate daily update
        mvc.perform(post("/api/v1/progress")
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "plan", Map.of("planId", plan1Id),
                                "activityKey", "walk-30-minutes",
                                "activityName", "Walk 30 minutes",
                                "completed", false,
                                "entryDate", LocalDate.now().toString(),
                                "notes", "Morning check"))))
                .andExpect(status().isCreated());

        // Duplicate submission for same plan/activity/date updates existing record -> 200 OK
        mvc.perform(post("/api/v1/progress")
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "plan", Map.of("planId", plan1Id),
                                "activityKey", "walk-30-minutes",
                                "activityName", "Walk 30 minutes",
                                "completed", true,
                                "entryDate", LocalDate.now().toString(),
                                "notes", "Completed evening walk"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true));

        // Negative: Activity not in plan rejected
        mvc.perform(post("/api/v1/progress")
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "plan", Map.of("planId", plan1Id),
                                "activityKey", "skydiving",
                                "activityName", "Skydiving",
                                "completed", true,
                                "entryDate", LocalDate.now().toString()))))
                .andExpect(status().isBadRequest());

        // Negative: Future date rejected
        mvc.perform(post("/api/v1/progress")
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "plan", Map.of("planId", plan1Id),
                                "activityKey", "walk-30-minutes",
                                "activityName", "Walk 30 minutes",
                                "completed", true,
                                "entryDate", LocalDate.now().plusDays(1).toString()))))
                .andExpect(status().isBadRequest());

        // Negative: Patient 1 cannot update Patient 2's progress
        mvc.perform(post("/api/v1/progress")
                        .header("Authorization", "Bearer " + patient1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient2Id),
                                "plan", Map.of("planId", plan1Id),
                                "activityKey", "walk-30-minutes",
                                "activityName", "Walk 30 minutes",
                                "completed", true,
                                "entryDate", LocalDate.now().toString()))))
                .andExpect(status().isForbidden());

        // 13. Provider creates immediate reminder & scheduled reminder
        MvcResult notifRes = mvc.perform(post("/api/v1/notifications")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "type", "REMINDER",
                                "audience", "PATIENT",
                                "message", "Take Vitamin D3 after breakfast"))))
                .andExpect(status().isCreated())
                .andReturn();
        long notifId = mapper.readTree(notifRes.getResponse().getContentAsString()).get("notificationId").asLong();

        // Scheduled reminder in the past (due) vs future
        mvc.perform(post("/api/v1/notifications")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "patient", Map.of("patientId", patient1Id),
                                "type", "FOLLOW_UP",
                                "audience", "PATIENT",
                                "message", "Future scheduled check-in",
                                "scheduledAt", LocalDateTime.now().plusDays(1).toString()))))
                .andExpect(status().isCreated());

        // 14. Patient sees due notification only, marks as read
        mvc.perform(get("/api/v1/notifications").param("patientId", String.valueOf(patient1Id))
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].message").value("Take Vitamin D3 after breakfast"));

        mvc.perform(patch("/api/v1/notifications/" + notifId + "/read")
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));

        // 15. Missed activities generate provider alerts
        notificationScheduler.alertForMissedActivities();
        assertTrue(notificationRepository.findByPatientPatientIdAndAudienceOrderByCreatedAtDesc(patient1Id, "PROVIDER")
                .stream().anyMatch(n -> "MISSED_ACTIVITY".equals(n.getType())));

        // Patient still does not see PROVIDER-only alerts
        mvc.perform(get("/api/v1/notifications").param("patientId", String.valueOf(patient1Id))
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        // 16 & 17. Weekly and Monthly reports generated from actual DB records
        mvc.perform(post("/api/v1/reports/generate/" + patient1Id).param("period", "WEEKLY")
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.period").value("WEEKLY"))
                .andExpect(jsonPath("$.totalActivities").value(1))
                .andExpect(jsonPath("$.completedActivities").value(1))
                .andExpect(jsonPath("$.completionRate").value(100.0));

        mvc.perform(post("/api/v1/reports/generate/" + patient1Id).param("period", "MONTHLY")
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.period").value("MONTHLY"))
                .andExpect(jsonPath("$.totalActivities").value(1));

        // Negative: Deactivated patient account cannot log in AND existing JWT is rejected
        mvc.perform(delete("/api/v1/patients/" + patient1Id)
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isNoContent());

        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", "aarav.sharma@wellness-test.local", "password", "PatientPass123!"))))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/v1/patients/" + patient1Id)
                        .header("Authorization", "Bearer " + patient1Token))
                .andExpect(status().isUnauthorized());
    }
}
