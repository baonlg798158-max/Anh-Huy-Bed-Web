package com.anhhuybed.modules.catalog.infrastructure;

import com.anhhuybed.modules.catalog.domain.ProductImage;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductImageRepository extends JpaRepository<ProductImage, Long> {
    List<ProductImage> findByProductIdOrderByPrimaryImageDescSortOrderAscIdAsc(Long productId);
    List<ProductImage> findByProductIdInOrderByPrimaryImageDescSortOrderAscIdAsc(Collection<Long> productIds);
}
