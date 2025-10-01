const { validationResult } = require("express-validator");

const userModel = require("../models/user.model.js");

const { JWT_REFRESH_TOKEN_EXPIRY, COOKIES_SECURE, COOKIE_SAMESITE } = process.env;

module.exports.register = async (req, res) => {
  const { username, password } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const isUserExist = await userModel.findOne({ username: username.toLowerCase() });

  if (isUserExist) {
    return res.status(409).json({ message: "Username not available!" });
  }

  const user = await userModel.create({
    username: username.toLowerCase(),
    password: await userModel.hashPassword(password),
  });

  const tokens = user.signTokens();

  res.status(201).cookie("access", tokens.access, {
    httpOnly: true,
    secure: COOKIES_SECURE == "true",
    sameSite: COOKIE_SAMESITE,
    maxAge: Number(JWT_REFRESH_TOKEN_EXPIRY) * 1000,
  }).cookie("refresh", tokens.refresh, {
    httpOnly: true,
    secure: COOKIES_SECURE == "true",
    sameSite: COOKIE_SAMESITE,
    maxAge: Number(JWT_REFRESH_TOKEN_EXPIRY) * 1000,
  }).json({ message: "Created!" });
};

module.exports.login = async (req, res) => {
  const { username, password } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const user = await userModel.findOne({ username: username.toLowerCase() }).select("+password");

  const isCredentialsMatch = user && await user.comparePassword(password);

  if (!isCredentialsMatch) {
    return res.status(401).json({ message: "Invalid credentials!" });
  }

  const tokens = user.signTokens();

  user.active = true;
  await user.save();

  res.status(200).cookie("access", tokens.access, {
    httpOnly: true,
    secure: COOKIES_SECURE == "true",
    sameSite: COOKIE_SAMESITE,
    maxAge: Number(JWT_REFRESH_TOKEN_EXPIRY) * 1000,
  }).cookie("refresh", tokens.refresh, {
    httpOnly: true,
    secure: COOKIES_SECURE == "true",
    sameSite: COOKIE_SAMESITE,
    maxAge: Number(JWT_REFRESH_TOKEN_EXPIRY) * 1000,
  }).json({ message: "OK!" });
};

module.exports.checkCookies = async (req, res) => {
  res.status(200).json({ cookies: true });
};

module.exports.fetchData = async (req, res) => {
  const id = req.id;

  const { username, chats } = await userModel.findById(id);

  res.status(200).json({ id, username, chats });
};

module.exports.logout = async (req, res) => {
  const id = req.id;

  const user = await userModel.findById(id);

  user.active = false;
  await user.save();

  res.status(200).clearCookie("access").clearCookie("refresh").json({ message: "OK!" });
};

module.exports.createChat = async (req, res) => {
  const id = req.id;

  const { peer } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const user = await userModel.findById(id);
  const peerUser = await userModel.findById(peer);

  const isChatAlreadyExist = user.chats.some((chat) => chat.peer = peer)

  if (isChatAlreadyExist) {
    return res.status(409).json({ message: "User already in you chats!" });
  }

  if (!peerUser || id == peer) {
    return res.status(409).json({ message: "Invalid peer ID!" });
  }

  peerUser.chats.push({
    name: user.username,
    peer: id,
  });

  user.chats.push({ name: peerUser.username, peer });

  await peerUser.save();
  await user.save();

  res.status(201).json({ message: "Created!" });
};

module.exports.createMessage = async (req, res) => {
  const id = req.id;
  
  const { name, text } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const user = await userModel.findById(id);

  const userChat = user.chats.find((chat) => chat.name === name);

  if (!userChat) {
    return res.status(404).json({ error: "Chat not found" });
  }

  const peerUser = await userModel.findById(userChat.peer);
  const peerChat = peerUser.chats.find((chat) => chat.peer === id);

  const message = { text, sender: id };

  userChat.messages.push(message);
  peerChat.messages.push(message);

  await user.save();
  await peerUser.save();

  res.status(201).json({ message: "Created!" });
};
