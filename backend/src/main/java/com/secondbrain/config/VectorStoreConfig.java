package com.secondbrain.config;

import com.secondbrain.repository.VectorChunkRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import java.io.File;

@Configuration
public class VectorStoreConfig {
    private static final Logger logger = LoggerFactory.getLogger(VectorStoreConfig.class);

    @Value("${app.rag.vector-store-file:./data/vector_store.json}")
    private String vectorStoreFilePath;

    @Bean
    @Primary
    public PersistentVectorStore persistentVectorStore(EmbeddingModel embeddingModel,
                                                       VectorChunkRepository vectorChunkRepository) {
        logger.info("Configuring DB-backed PersistentVectorStore (fallback file: {})", vectorStoreFilePath);
        File file = new File(vectorStoreFilePath);
        return new PersistentVectorStore(embeddingModel, file, vectorChunkRepository);
    }

    @Bean
    public VectorStore vectorStore(PersistentVectorStore persistentVectorStore) {
        return persistentVectorStore;
    }

    @Bean
    public SimpleVectorStore simpleVectorStore(PersistentVectorStore persistentVectorStore) {
        return persistentVectorStore;
    }
}
