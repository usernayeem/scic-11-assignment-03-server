require("dotenv").config();
const express = require("express");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const app = express();
const PORT = process.env.PORT || 3000;

//Middleware
app.use(cors());
app.use(express.json());

// JWT middleware to verify token
const verifyJWT = (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authorization.split(" ")[1];
  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }
    req.decoded = decoded;
    next();
  });
};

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
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );

    const db = client.db("hotelNest");
    const roomsCollection = db.collection("rooms");
    const contactCollection = db.collection("contacts");
    const bookingsCollection = db.collection("bookings");
    const usersCollection = db.collection("users");

    app.get("/", (req, res) => {
      res.send("Hotel Nest");
    });

    // JWT token creation endpoint
    app.post("/jwt", async (req, res) => {
      try {
        const { email } = req.body;

        if (!email) {
          return res.status(400).json({ message: "Email is required" });
        }

        // Create JWT token with email as payload
        const token = jwt.sign({ email }, process.env.JWT_SECRET, {
          expiresIn: "7d", // Token expires in 7 days
        });

        res.status(200).json({ token });
      } catch (error) {
        res.status(500).json({ message: "Failed to create token" });
      }
    });

    // Verify JWT token endpoint
    app.get("/verify-jwt", verifyJWT, (req, res) => {
      res.status(200).json({
        message: "Token is valid",
        email: req.decoded.email,
      });
    });

    // Get all rooms endpoint with price filtering (public route)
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

    // Get single room by ID endpoint (public route)
    app.get("/rooms/:id", async (req, res) => {
      try {
        const { id } = req.params;

        const room = await roomsCollection.findOne({ _id: new ObjectId(id) });

        res.status(200).json(room);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch room details" });
      }
    });

    // Book a date for a specific room (protected route)
    app.patch("/rooms/:id/book-date", verifyJWT, async (req, res) => {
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

    // Create a new booking (protected route)
    app.post("/bookings", verifyJWT, async (req, res) => {
      try {
        const bookingData = req.body;
        const userEmail = req.decoded.email;

        // Verify that the booking is for the authenticated user
        if (bookingData.userEmail !== userEmail) {
          return res
            .status(403)
            .json({ message: "Unauthorized: Email mismatch" });
        }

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

    // Get user bookings (protected route)
    app.get("/bookings/:userEmail", verifyJWT, async (req, res) => {
      try {
        const { userEmail } = req.params;
        const authenticatedEmail = req.decoded.email;

        // Verify that user can only access their own bookings
        if (userEmail !== authenticatedEmail) {
          return res
            .status(403)
            .json({
              message: "Unauthorized: Cannot access other user's bookings",
            });
        }

        const bookings = await bookingsCollection
          .find({ userEmail })
          .sort({ createdAt: -1 })
          .toArray();

        res.status(200).json(bookings);
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch bookings" });
      }
    });

    // Cancel a booking (protected route)
    app.delete("/bookings/:id", verifyJWT, async (req, res) => {
      try {
        const { id } = req.params;
        const { userEmail } = req.body;
        const authenticatedEmail = req.decoded.email;

        // Verify that user can only cancel their own bookings
        if (userEmail !== authenticatedEmail) {
          return res
            .status(403)
            .json({
              message: "Unauthorized: Cannot cancel other user's bookings",
            });
        }

        // Find the booking
        const booking = await bookingsCollection.findOne({
          _id: new ObjectId(id),
          userEmail: authenticatedEmail,
        });

        if (!booking) {
          return res
            .status(404)
            .json({ message: "Booking not found or unauthorized" });
        }

        // Remove the date from room's booked dates
        await roomsCollection.updateOne(
          { _id: new ObjectId(booking.roomId) },
          { $pull: { bookedDates: booking.bookingDate } }
        );

        // Delete the booking
        const result = await bookingsCollection.deleteOne({
          _id: new ObjectId(id),
          userEmail: authenticatedEmail,
        });

        res.status(200).json({ message: "Booking cancelled successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to cancel booking" });
      }
    });

    // Remove date from room's booked dates (protected route)
    app.patch("/rooms/:id/remove-date", verifyJWT, async (req, res) => {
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

    // Update booking (protected route)
    app.patch("/bookings/:id", verifyJWT, async (req, res) => {
      try {
        const { id } = req.params;
        const updateData = req.body;
        const authenticatedEmail = req.decoded.email;

        // Find the booking to verify ownership
        const booking = await bookingsCollection.findOne({
          _id: new ObjectId(id),
          userEmail: authenticatedEmail,
        });

        if (!booking) {
          return res
            .status(404)
            .json({ message: "Booking not found or unauthorized" });
        }

        await bookingsCollection.updateOne(
          { _id: new ObjectId(id), userEmail: authenticatedEmail },
          { $set: { ...updateData, updatedAt: new Date() } }
        );

        res.status(200).json({ message: "Booking updated successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to update booking" });
      }
    });

    // Add review to room (protected route)
    app.patch("/rooms/:id/review", verifyJWT, async (req, res) => {
      try {
        const { id } = req.params;
        const { review } = req.body;
        const authenticatedEmail = req.decoded.email;

        // Verify that the review email matches authenticated user
        if (review.userEmail !== authenticatedEmail) {
          return res
            .status(403)
            .json({ message: "Unauthorized: Email mismatch" });
        }

        await roomsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $push: { reviews: review } }
        );

        res.status(200).json({ message: "Review added successfully" });
      } catch (error) {
        res.status(500).json({ message: "Failed to add review" });
      }
    });

    // Update existing review (protected route)
    app.patch("/rooms/:id/review/update", verifyJWT, async (req, res) => {
      try {
        const { id } = req.params;
        const { userEmail, review } = req.body;
        const authenticatedEmail = req.decoded.email;

        // Verify that user can only update their own review
        if (userEmail !== authenticatedEmail) {
          return res
            .status(403)
            .json({
              message: "Unauthorized: Cannot update other user's review",
            });
        }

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

    // Contact form submission endpoint (public route)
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
    // Get latest 6 reviews across all rooms (public route)
    app.get("/reviews/latest", async (req, res) => {
      try {
        const rooms = await roomsCollection.find({}).toArray();

        // Extract all reviews with room info
        const allReviews = [];
        rooms.forEach((room) => {
          if (room.reviews && room.reviews.length > 0) {
            room.reviews.forEach((review) => {
              allReviews.push({
                ...review,
                roomName: room.name,
                roomLocation: room.location,
                roomId: room._id,
              });
            });
          }
        });

        // Sort by date and get latest 6
        const latestReviews = allReviews
          .sort((a, b) => new Date(b.date) - new Date(a.date))
          .slice(0, 6);

        // Calculate stats
        const stats = {
          averageRating: 0,
          totalReviews: 0,
          satisfactionRate: 0,
          returnGuests: 95,
        };

        if (allReviews.length > 0) {
          const totalRating = allReviews.reduce(
            (sum, review) => sum + review.rating,
            0
          );
          const averageRating = (totalRating / allReviews.length).toFixed(1);
          const fiveStarReviews = allReviews.filter(
            (review) => review.rating >= 4
          ).length;
          const satisfactionRate = Math.round(
            (fiveStarReviews / allReviews.length) * 100
          );

          stats.averageRating = parseFloat(averageRating);
          stats.totalReviews = allReviews.length;
          stats.satisfactionRate = satisfactionRate;
        }

        res.status(200).json({
          reviews: latestReviews,
          stats: stats,
        });
      } catch (error) {
        res.status(500).json({ message: "Failed to fetch reviews" });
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
