//Homepage.jsx
import React, { useEffect, useState, useMemo } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { fetchImages, fetchCast } from "../utils/tmdb";
import MovieCard from "../components/MovieCard";
import Sidebar from "../components/Sidebar";
import Pagination from "../components/Pagination";
import Layout from "../components/Layout";
import styles from "../styles/HomePage.module.css";

export default function HomePage() {
  const [movies, setMovies] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [searchParams] = useSearchParams();
  const [imageCounts, setImageCounts] = useState({});
  const [casts, setCasts] = useState({});

  const pageFromUrl = Number(searchParams.get("page")) || 1;
  const [currentPage, setCurrentPage] = useState(pageFromUrl);

  const TMDB_TOKEN = import.meta.env.VITE_TMDB_TOKEN;
  const [directors, setDirectors] = useState([]);
  const [genres, setGenres] = useState([]);
  const [studios, setStudios] = useState([]);
  const navigate = useNavigate();

  const headers = useMemo(
    () => ({
      accept: "application/json",
      Authorization: `Bearer ${TMDB_TOKEN}`,
    }),
    [TMDB_TOKEN],
  );

  
useEffect(() => {
  let cancelled = false;

  async function loadStudioAndDirectorData() {
    try {
      // Fetch 5 movie pages together
      const pageResults = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          fetch(
            `https://api.themoviedb.org/3/discover/movie?with_original_language=hi&page=${i + 1}`,
            { headers }
          ).then((res) => {
            if (!res.ok) throw new Error("Movie request failed");
            return res.json();
          })
        )
      );

      const moviesList = pageResults.flatMap(
        (page) => page.results || []
      );

      const studioMap = new Map();
      const directorMap = new Map();

      // Limit simultaneous requests to avoid overwhelming TMDB
      let index = 0;

      async function worker() {
        while (index < moviesList.length) {
          const movie = moviesList[index++];

          try {
            const res = await fetch(
              `https://api.themoviedb.org/3/movie/${movie.id}?append_to_response=credits`,
              { headers }
            );

            if (!res.ok) continue;

            const detail = await res.json();

            // Collect studios
            detail.production_companies?.forEach((company) => {
              if (!studioMap.has(company.id)) {
                studioMap.set(company.id, {
                  id: company.id,
                  name: company.name,
                  movieIds: new Set(),
                });
              }

              studioMap.get(company.id).movieIds.add(movie.id);
            });

            // Collect directors
            const uniqueDirectors = new Map();

            detail.credits?.crew
              ?.filter((person) => person.job === "Director")
              .forEach((director) => {
                uniqueDirectors.set(director.id, director);
              });

            uniqueDirectors.forEach((director) => {
              if (!directorMap.has(director.id)) {
                directorMap.set(director.id, {
                  id: director.id,
                  name: director.name,
                  movieIds: new Set(),
                });
              }

              directorMap.get(director.id).movieIds.add(movie.id);
            });

          }
          catch (error) {
            console.error(
              `Failed to load movie ${movie.id}:`,
              error
            );
          }
        }
      }

      await Promise.all(
        Array.from({ length: 8 }, () => worker())
      );

      if (cancelled) return;

      setStudios(
        Array.from(studioMap.values())
          .map((s) => ({
            id: s.id,
            name: s.name,
            count: s.movieIds.size,
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      );

      setDirectors(
        Array.from(directorMap.values())
          .map((d) => ({
            id: d.id,
            name: d.name,
            count: d.movieIds.size,
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      );

    } catch (error) {
      console.error("Studio/Director loading error:", error);
    }
  }

  loadStudioAndDirectorData();

  return () => {
    cancelled = true;
  };
}, [headers]);

  useEffect(() => {
    async function loadGenres() {
      const res = await fetch("https://api.themoviedb.org/3/genre/movie/list", {
        headers,
      });

      const data = await res.json();
      setGenres(data.genres || []);
    }

    loadGenres();
  }, [TMDB_TOKEN, headers]);

  // 🔥 Fetch Hindi movies directly from TMDB
  useEffect(() => {
    async function loadMovies() {
      const url =
        `https://api.themoviedb.org/3/discover/movie?with_original_language=hi&include_adult=true&sort_by=primary_release_date.desc&page=${currentPage}`.replace(
          /\s+/g,
          "",
        );

      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          Authorization: `Bearer ${TMDB_TOKEN}`,
        },
      });

      const data = await res.json();

      setMovies(data.results || []);
      setTotalPages(data.total_pages || 1);
    }

    loadMovies();
  }, [currentPage, TMDB_TOKEN]);

  
useEffect(() => {
  let cancelled = false;

  async function loadMovieExtras() {
    if (!movies.length) return;

    const results = await Promise.all(
      movies.map(async (movie) => {
        const [backdrops, cast] = await Promise.all([
          fetchImages(movie.id),
          fetchCast(movie.id),
        ]);

        return {
          id: movie.id,
          imageCount: backdrops.length,
          cast,
        };
      })
    );

    if (cancelled) return;

    const imageMap = {};
    const castMap = {};

    results.forEach((movie) => {
      imageMap[movie.id] = movie.imageCount;
      castMap[movie.id] = movie.cast;
    });

    setImageCounts(imageMap);
    setCasts(castMap);
  }

  loadMovieExtras();

  return () => {
    cancelled = true;
  };
}, [movies]);
  return (
  <Layout
    title="TMDB.com"
    results={movies.length}
    filter={
      <>
        <div className={styles.filterWrapper}>
          <div className={styles.filterPanel}>
            {/* STUDIOS */}
            <div className={styles.filterColumn}>
              <h4>- by studios:</h4>

              <div className={styles.filterList}>
                {studios.map((s) => (
                  <div
                    key={s.id}
                    className={styles.filterItem}
                    onClick={() =>
                      navigate(`/studio/${encodeURIComponent(s.name)}`)
                    }
                  >
                    {s.name} [{s.count}]
                  </div>
                ))}
              </div>
            </div>

            {/* DIRECTORS */}
            <div className={styles.filterColumn}>
              <h4>- by directors:</h4>

              <div className={styles.filterList}>
                {directors.map((d) => (
                  <div
                    key={d.id}
                    className={styles.filterItem}
                    onClick={() =>
                      navigate(`/director/${encodeURIComponent(d.name)}`)
                    }
                  >
                    {d.name} [{d.count}]
                  </div>
                ))}
              </div>
            </div>

            {/* GENRES */}
            <div className={styles.filterColumn}>
              <h4>- by genres:</h4>

              <div className={styles.filterList}>
                {genres.map((g) => (
                  <div
                    key={g.id}
                    className={styles.filterItem}
                    onClick={() =>
                      navigate(`/genre/${encodeURIComponent(g.name)}`)
                    }
                  >
                    {g.name}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.expandBar}>
          Expand Filter
        </div>
      </>
    }
    pagination={
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPage={(p) => setCurrentPage(p)}
      />
    }
  >
    <div className={styles.movieSection}>
      <div className={styles.movieHeader}>
        <b>{movies.length.toLocaleString()} Movies</b> hide tab
      </div>

      <div className={styles.grid}>
        {movies.map((m) => (
          <MovieCard
            key={m.id}
            id={m.id}
            date={m.release_date?.slice(0, 4)}
            title={m.title}
            image={
              m.poster_path
                ? `https://image.tmdb.org/t/p/w342${m.poster_path}`
                : "https://placehold.co/300x450?text=No+Poster"
            }
            count={imageCounts[m.id] || 0}
            cast={casts[m.id] || []}
          />
        ))}
      </div>

      <button className={styles.showMore}>
        Show More Results
      </button>
    </div>
  </Layout>
);
}
