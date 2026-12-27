import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Layout from "../components/Layout";
import MovieCard from "../components/MovieCard";
import styles from "../styles/HomePage.module.css";
import { fetchImages, fetchCast } from "../utils/tmdb";

export default function SeriesDetails() {
  const { id } = useParams();

  const [collection, setCollection] = useState(null);
  const [imageCounts, setImageCounts] = useState({});
  const [casts, setCasts] = useState({});

  const TMDB_TOKEN = import.meta.env.VITE_TMDB_TOKEN;

  useEffect(() => {
    async function load() {
      const headers = {
        Authorization: `Bearer ${TMDB_TOKEN}`,
        accept: "application/json",
      };

      const data = await fetch(
        `https://api.themoviedb.org/3/collection/${id}`,
        { headers }
      ).then((r) => r.json());

      setCollection(data);
    }

    load();
  }, [id, TMDB_TOKEN]);

  useEffect(() => {
    async function loadImages() {
      if (!collection) return;

      const results = await Promise.all(
        collection.parts.map(async (movie) => ({
          id: movie.id,
          count: (await fetchImages(movie.id)).length,
        }))
      );

      const map = {};
      results.forEach((r) => (map[r.id] = r.count));

      setImageCounts(map);
    }

    loadImages();
  }, [collection]);

  useEffect(() => {
    async function loadCast() {
      if (!collection) return;

      const results = await Promise.all(
        collection.parts.map(async (movie) => ({
          id: movie.id,
          cast: await fetchCast(movie.id),
        }))
      );

      const map = {};
      results.forEach((r) => (map[r.id] = r.cast));

      setCasts(map);
    }

    loadCast();
  }, [collection]);

  if (!collection) return null;

  return (
    <Layout
      title={collection.name}
      results={collection.parts.length}
      filter={null}
      pagination={null}
    >
      <div className={styles.movieSection}>
        <div className={styles.movieHeader}>
          <b>{collection.parts.length} Movies</b> in this series
        </div>

        {collection.overview && (
          <div
            style={{
              background: "#fff",
              padding: "15px",
              border: "1px solid #ddd",
              marginBottom: "20px",
              lineHeight: 1.6,
            }}
          >
            {collection.overview}
          </div>
        )}

        <div className={styles.grid}>
          {collection.parts.map((movie) => (
            <MovieCard
              key={movie.id}
              id={movie.id}
              title={movie.title}
              date={movie.release_date?.slice(0, 4)}
              image={
                movie.poster_path
                  ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
                  : "https://placehold.co/300x450?text=No+Poster"
              }
              count={imageCounts[movie.id] || 0}
              cast={casts[movie.id] || []}
            />
          ))}
        </div>
      </div>
    </Layout>
  );
}