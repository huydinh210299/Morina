const mongoose = require("mongoose");

const orderLineSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product"
    },
    accessory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Accessory"
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    amount: {
      type: Number,
      default: 1,
      min: 1
    },
    useGeneralTimes: {
      type: Boolean,
      default: true
    },
    startTime: {
      type: Date,
      required: true
    },
    endTime: {
      type: Date,
      required: true
    }
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    type: {
      type: Number,
      enum: [0, 1],
      required: true
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      trim: true
    },
    customerName: {
      type: String,
      required: true,
      trim: true
    },
    orderAmount: {
      type: Number,
      required: true,
      min: 0
    },
    surcharge: {
      type: Number,
      default: 0,
      min: 0
    },
    deposit: {
      type: Number,
      default: 0,
      min: 0
    },
    bookship: {
      type: Boolean,
      default: false
    },
    important: {
      type: Boolean,
      default: false
    },
    note: {
      type: String,
      trim: true,
      default: ""
    },
    images: { type: [String], default: [] },
    products: [orderLineSchema],
    accessories: [orderLineSchema],
    generalStartTime: {
      type: Date,
      required: true
    },
    generalEndTime: {
      type: Date,
      required: true
    },
    payments: [paymentSchema],
    alreadyPickup: {
      type: Boolean,
      default: false
    },
    returned: {
      type: Boolean,
      default: false
    },
    returnDeposit: {
      type: Boolean,
      default: false
    },
    createdAt: {
      type: Date,
      immutable: false
    },
    createdBy: {
      type: String,
      required: true
    },
    updatedBy: {
      type: String,
      required: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Order", orderSchema);
