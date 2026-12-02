package dev.laplap.user;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * {@code users} table. Every query only sees live rows ({@code deleted_at IS NULL}, DB-03).
 * Username comparisons are case-insensitive through the {@code utf8mb4_0900_ai_ci} collation.
 */
@Mapper
public interface UserMapper {

	Optional<User> findById(@Param("id") long id);

	Optional<User> findByUsername(@Param("username") String username);

	boolean existsByUsername(@Param("username") String username);

	/** Throws {@code DuplicateKeyException} when a live user already has this username (DB-04, DB-05). */
	void insert(NewUser user);

	int updatePasswordHash(@Param("id") long id, @Param("passwordHash") String passwordHash);

}
