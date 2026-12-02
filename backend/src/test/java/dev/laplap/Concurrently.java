package dev.laplap;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Starts tasks at the same moment on 8 threads and waits for all of them (DB-05 concurrency tests). */
public final class Concurrently {

	private Concurrently() {
	}

	public static List<Future<Object>> run(List<Callable<Object>> tasks) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			CountDownLatch start = new CountDownLatch(1);
			List<Future<Object>> futures = new ArrayList<>();
			for (Callable<Object> task : tasks) {
				futures.add(pool.submit(() -> {
					start.await();
					return task.call();
				}));
			}
			start.countDown();
			for (Future<Object> f : futures) {
				try {
					f.get();
				}
				catch (ExecutionException ignored) {
					// Callers check the outcome they expect.
				}
			}
			return futures;
		}
		finally {
			pool.shutdown();
		}
	}

}
