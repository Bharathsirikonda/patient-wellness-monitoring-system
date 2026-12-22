package com.patientwellness.common;
import org.springframework.web.bind.annotation.*;import java.time.*;import java.util.*;
@RestController @RequestMapping("/api/v1/health") public class HealthController {@GetMapping public Map<String,Object> health(){return Map.of("status","UP","service","patient-wellness-api","timestamp",Instant.now());}}
