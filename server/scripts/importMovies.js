
const mongoose = require("mongoose");
const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, "..", ".env")
});

const Movie = require("../models/Movie");

const BASE_URL = "https://api.themoviedb.org/3";
const TOKEN = process.env.TMDB_TOKEN;
const API_KEY = process.env.TMDB_API_KEY;

const delay = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const { spawn } = require("child_process");


async function tmdbFetch(url) {
  const requestUrl = new URL(url);
  requestUrl.searchParams.set("api_key", API_KEY);

  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      const result = await new Promise((resolve, reject) => {
        const child = spawn(
          "curl.exe",
          ["--config", "-"],
          { windowsHide: true }
        );

        let stdout = "";
        let stderr = "";

        child.stdout.on("data", chunk => {
          stdout += chunk;
        });

        child.stderr.on("data", chunk => {
          stderr += chunk;
        });

        child.on("error", reject);

        child.on("close", code => {
          if (code !== 0) {
            reject(new Error("TMDB network request failed"));
            return;
          }

          const splitAt = stdout.lastIndexOf("\n");
          const body = stdout.slice(0, splitAt);
          const status = Number(stdout.slice(splitAt + 1));

          resolve({ body, status, stderr });
        });

        child.stdin.end(
          `url = "${requestUrl.toString()}"\n` +
          `silent\nshow-error\n` +
          `write-out = "\\n%{http_code}"\n`
        );
      });

      if (result.status >= 200 && result.status < 300) {
        return JSON.parse(result.body);
      }

      if (result.status !== 429 && result.status < 500) {
        throw new Error(`TMDB HTTP error: ${result.status}`);
      }

      throw new Error(`Temporary TMDB error: ${result.status}`);
    } catch (error) {
      if (attempt === 8) {
        throw new Error("TMDB request failed after 8 attempts.");
      }

      const wait = Math.min(2000 * attempt, 15000);
      console.log(`TMDB request failed. Retrying in ${wait / 1000}s (${attempt}/8)...`);

      await delay(wait);
    }
  }
}



async function importYear(year) {
  console.log(`\nImporting Hindi movies from ${year}...`);

  const dateFrom = `${year}-01-01`;
  const dateTo = `${year}-12-31`;

  const firstPage = await tmdbFetch(
    `${BASE_URL}/discover/movie?with_original_language=hi` +
    `&primary_release_date.gte=${dateFrom}` +
    `&primary_release_date.lte=${dateTo}` +
    `&sort_by=primary_release_date.asc&page=1`
  );

  const totalPages = Math.min(firstPage.total_pages || 0, 500);

  console.log(`Pages available: ${firstPage.total_pages || 0}`);

  for (let page = 1; page <= totalPages; page++) {
    const data = page === 1
      ? firstPage
      : await tmdbFetch(
          `${BASE_URL}/discover/movie?with_original_language=hi` +
          `&primary_release_date.gte=${dateFrom}` +
          `&primary_release_date.lte=${dateTo}` +
          `&sort_by=primary_release_date.asc&page=${page}`
        );

    const movies = data.results || [];

    for (let i = 0; i < movies.length; i += 5) {
      const batch = movies.slice(i, i + 5);

      const details = await Promise.all(
        batch.map(async (movie) => {
          try {
            return await tmdbFetch(
              `${BASE_URL}/movie/${movie.id}?append_to_response=credits`
            );
          } catch (error) {
            console.error(`Failed movie ${movie.id}:`, error.message);
            return null;
          }
        })
      );

      const operations = details
        .filter(Boolean)
        .map((movie) => ({
          updateOne: {
            filter: { tmdbId: movie.id },
            update: {
              $set: {
                title: movie.title || movie.original_title || "",
                releaseDate: movie.release_date || "",
                productionCompanies: (movie.production_companies || []).map(
                  (company) => ({
                    id: company.id,
                    name: company.name
                  })
                ),
                directors: (movie.credits?.crew || [])
                  .filter((person) => person.job === "Director")
                  .map((person) => ({
                    id: person.id,
                    name: person.name
                  }))
              }
            },
            upsert: true
          }
        }));

      if (operations.length > 0) {
        await Movie.bulkWrite(operations);
      }

      await delay(300);
    }

    console.log(`Year ${year}: page ${page}/${totalPages} completed`);
  }

  console.log(`Finished ${year}`);
}

async function startImport() {
  try {
    if (!API_KEY || API_KEY === "YOUR_V3_API_KEY") {
        throw new Error("Please add your TMDB v3 API key in server/.env");
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected!");

    for (let year = 1900; year <= new Date().getFullYear(); year++) {
      await importYear(year);
    }

    const total = await Movie.countDocuments();
    console.log(`\nImport completed! Total unique movies: ${total}`);
  } catch (error) {
    console.error("Import failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

startImport();
