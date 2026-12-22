package com.patientwellness.plan;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface WellnessPlanRepository extends JpaRepository<WellnessPlan,Long>{
 List<WellnessPlan> findByPatientPatientIdAndActiveTrueOrderByCreatedAtDesc(Long patientId);
 List<WellnessPlan> findByActiveTrueOrderByCreatedAtDesc();
}
