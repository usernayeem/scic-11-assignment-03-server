require("dotenv").config();
const express = require("express");
const { MongoClient, ServerApiVersion } = require("mongodb");
const cors = require("cors");
const app = express();
const PORT = process.env.PORT || 3000;

//Middleware
app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(process.env.MONGO_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );

    const db = client.db("hotelNest");
    const roomsCollection = db.collection("rooms");
    const contactCollection = db.collection("contacts");

    app.get("/", (req, res) => {
      res.send("Hotel Nest");
    });

    // Get all rooms endpoint with price filtering
    app.get("/rooms", async (req, res) => {
      try {
        const { minPrice, maxPrice } = req.query;

        // Build filter query
        let filterQuery = {};

        if (minPrice || maxPrice) {
          filterQuery.price = {};
          if (minPrice) {
            filterQuery.price.$gte = parseInt(minPrice);
          }
          if (maxPrice) {
            filterQuery.price.$lte = parseInt(maxPrice);
          }
        }

        const rooms = await roomsCollection.find(filterQuery).toArray();
        res.status(200).json(rooms);
      } catch (error) {
        console.error("Error fetching rooms:", error);
        res.status(500).json({ message: "Failed to fetch rooms" });
      }
    });

    // Contact form submission endpoint
    app.post("/contact", async (req, res) => {
      try {
        const contactData = req.body;
        // Insert into database
        const result = await contactCollection.insertOne(contactData);
        res.status(201).json(result);
      } catch (error) {
        res.status(500).json({ message: "Failed to add tip" });
      }
    });
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
  }
}
run().catch(console.dir);

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
