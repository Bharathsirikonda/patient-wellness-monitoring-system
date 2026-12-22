package com.patientwellness;

import com.patientwellness.patient.PatientProfile;
import com.patientwellness.patient.PatientProfileRepository;
import com.patientwellness.security.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {
    @Mock UserAccountRepository users;
    @Mock PasswordEncoder passwords;
    @Mock JwtService jwt;
    @Mock PatientProfileRepository patients;

    @Test
    void patientRegistrationLinksAnExistingFacilityProfile() {
        PatientProfile profile = new PatientProfile();
        profile.setPatientId(42L);
        profile.setName("Registered by clinic");
        profile.setEmail("patient@example.com");

        when(users.findByEmailIgnoreCase("patient@example.com")).thenReturn(Optional.empty());
        when(patients.findByEmailIgnoreCase("patient@example.com")).thenReturn(Optional.of(profile));
        when(patients.save(profile)).thenReturn(profile);
        when(passwords.encode("a-strong-password")).thenReturn("hashed-password");
        when(users.save(any(UserAccount.class))).thenAnswer(invocation -> {
            UserAccount account = invocation.getArgument(0);
            return account;
        });
        when(jwt.issue(any(UserAccount.class))).thenReturn("signed-token");

        AuthService service = new AuthService(users, passwords, jwt, patients);
        Map<String, Object> result = service.registerPatient(
                "Patient Name", " PATIENT@example.com ", "a-strong-password", 30,
                "9999999999", "Hyderabad", "No known history");

        assertEquals("signed-token", result.get("accessToken"));
        assertEquals(42L, profile.getPatientId());
        assertEquals("patient@example.com", profile.getEmail());
        assertEquals("Patient Name", profile.getName());

        ArgumentCaptor<UserAccount> captor = ArgumentCaptor.forClass(UserAccount.class);
        verify(users).save(captor.capture());
        assertEquals(42L, captor.getValue().getPatientId());
        assertEquals(UserRole.PATIENT, captor.getValue().getRole());
        verify(patients).save(profile);
    }

    @Test
    void patientCannotReactivateAnInactiveProfileThroughSelfRegistration() {
        PatientProfile profile = new PatientProfile();
        profile.setPatientId(7L);
        profile.setEmail("inactive@example.com");
        profile.setActive(false);
        when(users.findByEmailIgnoreCase("inactive@example.com")).thenReturn(Optional.empty());
        when(patients.findByEmailIgnoreCase("inactive@example.com")).thenReturn(Optional.of(profile));

        AuthService service = new AuthService(users, passwords, jwt, patients);
        assertThrows(IllegalArgumentException.class, () -> service.registerPatient(
                "Inactive", "inactive@example.com", "a-strong-password", 25,
                null, null, null));
        verify(users, never()).save(any());
    }
}
