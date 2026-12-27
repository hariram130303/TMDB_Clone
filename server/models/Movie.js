
const mongoose = require("mongoose");

const movieSchema = new mongoose.Schema({
  tmdbId: {
    type: Number,
    required: true,
    unique: true
  },

  title: {
    type: String,
    required: true
  },

  releaseDate: {
    type: String,
    default: ""
  },

  productionCompanies: [
    {
      id: Number,
      name: String
    }
  ],

  directors: [
    {
      id: Number,
      name: String
    }
  ]
});

module.exports = mongoose.model("Movie", movieSchema);
