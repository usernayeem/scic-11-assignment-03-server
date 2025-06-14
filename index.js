require("dotenv").config();
const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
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
    const bookingsCollection = db.collection("bookings");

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
        res.status(500).json({ message: "Failed to fetch rooms" });
      }
    });

    // Get single room by ID endpoint
    app.get("/rooms/:id", async (req, res) => {
      try {
        const { id } = req.params;

        const room = await roomsCollection.findOne({ _id: new ObjectId(id) });

        res.status(200).json(room);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch room details" });
      }
    });

    // Book a date for a specific room
    app.patch("/rooms/:id/book-date", async (req, res) => {
      try {
        const { id } = req.params;
        const { date } = req.body;

        // Add date to booked dates
        const result = await roomsCollection.updateOne(
          { _id: new ObjectId(id) },
          {
            $addToSet: { bookedDates: date },
          }
        );

        res.status(200).json({ message: "Date booked successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to book date" });
      }
    });

    // Create a new booking
    app.post("/bookings", async (req, res) => {
      try {
        const bookingData = req.body;

        // Insert booking into database
        const result = await bookingsCollection.insertOne({
          ...bookingData,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        res.status(201).json({
          message: "Booking created successfully",
          bookingId: result.insertedId,
        });
      } catch (error) {
        res.status(500).json({ message: "Failed to create booking" });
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
        res.status(500).json({ message: "Failed to submit contact form" });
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
