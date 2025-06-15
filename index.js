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

    // Get user bookings
    app.get("/bookings/:userEmail", async (req, res) => {
      try {
        const { userEmail } = req.params;

        const bookings = await bookingsCollection
          .find({ userEmail })
          .sort({ createdAt: -1 })
          .toArray();

        res.status(200).json(bookings);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch bookings" });
      }
    });

    // Cancel a booking
    app.delete("/bookings/:id", async (req, res) => {
      try {
        const { id } = req.params;
        const { userEmail } = req.body;

        // Find the booking
        const booking = await bookingsCollection.findOne({
          _id: new ObjectId(id),
        });

        // Remove the date from room's booked dates
        await roomsCollection.updateOne(
          { _id: new ObjectId(booking.roomId) },
          { $pull: { bookedDates: booking.bookingDate } }
        );

        // Delete the booking
        const result = await bookingsCollection.deleteOne({
          _id: new ObjectId(id),
        });

        res.status(200).json({ message: "Booking cancelled successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to cancel booking" });
      }
    });

    // Remove date from room's booked dates
    app.patch("/rooms/:id/remove-date", async (req, res) => {
      try {
        const { id } = req.params;
        const { date } = req.body;

        await roomsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $pull: { bookedDates: date } }
        );

        res.status(200).json({ message: "Date removed successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to remove date" });
      }
    });

    // Update booking
    app.patch("/bookings/:id", async (req, res) => {
      try {
        const { id } = req.params;
        const updateData = req.body;

        await bookingsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { ...updateData, updatedAt: new Date() } }
        );

        res.status(200).json({ message: "Booking updated successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to update booking" });
      }
    });

    // Add review to room
    app.patch("/rooms/:id/review", async (req, res) => {
      try {
        const { id } = req.params;
        const { review } = req.body;

        await roomsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $push: { reviews: review } }
        );

        res.status(200).json({ message: "Review added successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to add review" });
      }
    });

    // Update existing review
    app.patch("/rooms/:id/review/update", async (req, res) => {
      try {
        const { id } = req.params;
        const { userEmail, review } = req.body;

        // Find and update the specific review by userEmail
        await roomsCollection.updateOne(
          { _id: new ObjectId(id), "reviews.userEmail": userEmail },
          {
            $set: {
              "reviews.$.rating": review.rating,
              "reviews.$.comment": review.comment,
              "reviews.$.date": review.date,
            },
          }
        );

        res.status(200).json({ message: "Review updated successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to update review" });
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
