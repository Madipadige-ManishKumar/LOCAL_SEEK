const express = require('express');
const bcrypt = require('bcrypt');
const bodyParser = require('body-parser');  // Add body-parser
const session = require('express-session');
const path = require('path');
const { MongoClient,ObjectId } = require('mongodb');
const app = express();
const port = 2006;
// const ObjectId = mongoose.Types.ObjectId;
const uri = "mongodb+srv://9jkRCv2eZwMykA5d:9jkRCv2eZwMykA5d@cluster0.midi5xt.mongodb.net/?retryWrites=true&w=majority";
const client = new MongoClient(uri);

app.set('views', './templates');

app.set('view engine', 'ejs');
// Middleware to parse incoming form data and JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());  // F
// 
app.use(session({
    secret: '9jkRCv2eZwMykA5d:9jkRCv2eZwMykA5d', // Secret key to sign the session ID cookie
    resave: false,             // Don't save the session if it's not modified
    saveUninitialized: false,  // Don't create a session until something is stored
    cookie: { secure: false }  // Set `secure: true` if you're using HTTPS
}));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB connection
let mydb, usersCollection,Product;
async function connectToDB() {
    try {
        await client.connect();
        console.log("Connected to MongoDB Atlas!");
        mydb = client.db("localseek");
        usersCollection = mydb.collection("user");
        Product = mydb.collection("product"); // Assuming you have a collection named 'product'
        // You can check if the collection exists by querying it.
        const usersCount = await usersCollection.countDocuments();
        console.log(`User collection has ${usersCount} document(s).`);
        

    } catch (error) {
        console.error("Error connecting to MongoDB Atlas:", error);
        process.exit(1); // Stop the server if MongoDB connection fails
    }
}

connectToDB();

// Route for the home page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'templates/index.html'), (err) => {
        if (err) {
            console.error('Error sending file:', err);
            res.status(500).send('Server Error');
        }
    });
});



app.get('/products', async (req, res) => {
    try {
        // Use the MongoDB native find method to get all products
        const products = await Product.find({}).toArray();  // toArray converts the cursor to an array
        const productCount = products.length;

        // Render the product list page and pass product data and count
        res.render('product', { products, productCount });
    } catch (error) {
        console.error(error);
        res.status(500).send('Error fetching products from database');
    }
});


app.get('/product/:id', async (req, res) => {
    try {
        const productId = req.params.id;  // Get the product ID from the URL parameter
        
        // Fetch the product from MongoDB by its unique ID
        const product = await Product.findOne({ _id: new ObjectId(productId) });
        console.log("Product ID:", productId);  // Log the product ID to verify it's being sent correctly
        
        // If the product is not found, return a 404 error
        if (!product) {
            return res.status(404).send('Product not found');
        }

        // Render the product detail page and pass the product data
        res.render('product-detail', { product });

    } catch (error) {
        console.error(error);
        res.status(500).send('Error fetching product details');
    }
});
// Route for the login page
app.get('/login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'templates/login.html'), (err) => {
        if (err) {
            console.error('Error sending file:', err);
            res.status(500).send('Server Error');
        }
    });
});

app.get('/signup.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'templates/signup.html'), (err) => {
        if (err) {
            console.error('Error sending file:', err);
            res.status(500).send('Server Error');
        }
    });
});

// Route for the home page after login
app.get('/home', (req, res) => {
    res.sendFile(path.join(__dirname, 'templates/home.html'), (err) => {
        if (err) {
            console.error('Error sending file:', err);
            res.status(500).send('Server Error');
        }
    });
});

// Login route - POST method
app.post('/loginauth', (req, res) => {
    const { email, pass } = req.body;

    console.log("Login attempt with email:", email);  // Log to verify if email is being sent
    // Find the user by email
    usersCollection.findOne({ email: email })
        .then(user => {
            if (!user) {
                return res.send({ exists: false, message: 'User not found' });
            }

            // Compare password with hashed password in the database
            bcrypt.compare(pass, user.password, (err, isMatch) => {
                if (err) {
                    console.error('Error comparing passwords:', err);
                    return res.status(500).send('Server Error');
                }

                if (!isMatch) {
                    return res.send({ exists: false, message: 'Incorrect password' });
                }
                req.session.userId = user._id;
                console.log('User authenticated');
                res.sendFile(path.join(__dirname, 'templates/home.html'));
            });
        })
        .catch(err => {
            console.error('Error finding user:', err);
            return res.status(500).send('Server Error');
        });
});

// Sign-up route - POST method
app.post('/signauth', async (req, res) => {
    const { email, pass, role } = req.body;  // Now this will work with body-parser
    console.log("Sign-up attempt with email:", email);  // Log to verify if email is being sent

    try {
        const existingUser = await usersCollection.findOne({ email: email });
        if (existingUser) {
            return res.status(400).send({ exists: true, message: 'User already exists' });
        }

        const hashedPassword = await bcrypt.hash(pass, 10);
        const newUser = {
            'email': email,
            'password': hashedPassword,
            'role': role,
            'cart':[],
        };

        await usersCollection.insertOne(newUser);
        console.log('User saved successfully');
        res.sendFile(path.join(__dirname, 'templates/login.html')); // Redirect to login after successful sign-up
    } catch (err) {
        console.error('Error handling sign up:', err);
        res.status(500).send('Server Error');
    }
});


app.get('/add/:productId', async (req, res) => {
    const { productId } = req.params;  // Extract the productId from the URL

    if (!req.session.userId) {
        return res.status(401).send('Please login first');
    }

    try {
        const user = await usersCollection.findOne({ _id: new ObjectId(req.session.userId) });

        if (!user) {
            return res.status(404).send('User not found');
        }

        // Add productId to cart array
        const updateResult = await usersCollection.updateOne(
            { _id: new ObjectId(req.session.userId) },
            { $push: { cart: productId } } // Use $push to add the productId to the cart list
        );

        if (updateResult.modifiedCount > 0) {
            return res.send('Product added to cart');
        } else {
            return res.status(400).send('Error adding product to cart');
        }
    } catch (error) {
        console.error('Error adding product to cart:', error);
        return res.status(500).send('Server Error');
    }
});



app.get('/profile', async (req, res) => {
    if (!req.session.userId) {
        return res.redirect('/login.html');  // Redirect if not logged in
    }

    try {
        const user = await usersCollection.findOne({ _id: new ObjectId(req.session.userId) });

        if (!user) {
            return res.status(404).send('User not found');
        }

        res.render('profile', { user });  // Send user object to profile.ejs

    } catch (error) {
        console.error('Error loading profile:', error);
        res.status(500).send('Server Error');
    }
});

// Start the server
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
