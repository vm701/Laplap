package dev.laplap.common.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * {@code @Async} runs large notification fan-outs after commit (RT-05) on Boot's application task executor;
 * {@code @Scheduled} sends the SSE heartbeat (RT-03).
 */
@Configuration(proxyBeanMethods = false)
@EnableAsync
@EnableScheduling
class AsyncConfig {
}
