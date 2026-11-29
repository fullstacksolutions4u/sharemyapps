const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String },
  googleId: { type: String },
  avatar: { type: String, default: '' },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  userType: { type: String, enum: ['developer', 'client', 'recruiter', 'mentee', 'mentor'], default: 'developer' },
  onboardingComplete: { type: Boolean, default: false },
  phone: { type: String, trim: true, default: '' },
  linkedinUrl: { type: String, trim: true, default: '' },
  githubUrl: { type: String, trim: true, default: '' },
  leetcodeUrl: { type: String, trim: true, default: '' },
  portfolioUrl: { type: String, trim: true, default: '' },
  cvUrl: { type: String, trim: true, default: '' },
  cvWasPlaceholder: { type: Boolean, default: false },
  bio: { type: String, trim: true, default: '' },
  // Client-specific fields
  companyName: { type: String, trim: true, default: '' },
  companyWebsite: { type: String, trim: true, default: '' },
  industry: { type: String, trim: true, default: '' },
  hrName: { type: String, trim: true, default: '' },
  requirements: { type: String, trim: true, default: '' },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  designations: [{ type: String, trim: true }],
  freelanceAvailable: { type: Boolean, default: false },
  freelanceRate: { type: Number, default: null },
  freelanceUnlocked: { type: Boolean, default: false },
  mentorshipAvailable: { type: Boolean, default: false },
  mentorshipRate: { type: Number, default: null },
  mentorshipUnlocked: { type: Boolean, default: false },
  projectMonetizeCredits: { type: Number, default: 0 },
  mentorshipTech: [{ type: String, trim: true }],
  familiarTech: [{ type: String, trim: true }],
  mentorshipSchedule: { type: mongoose.Schema.Types.Mixed, default: null },
  languagePreference: [{ type: String, trim: true }],
  badge: { type: String, enum: ['new_member', 'active', 'top', 'champion'], default: 'new_member' },
  regNumber: { type: Number, unique: true, sparse: true },
  hidden: { type: Boolean, default: false },
  isBlocked: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  joiningAvailability: { type: String, trim: true, default: '' },
  currentSalary: { type: Number, default: null },
  expectedSalary: { type: Number, default: null },
  preferredLocations: [{ type: String, trim: true }],
  jobMode: [{ type: String, trim: true }],
  yearsOfExperience: { type: String, trim: true, default: '' },
  gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
  place: { type: String, trim: true, default: '' },
  district: { type: String, trim: true, default: '' },
  state: { type: String, trim: true, default: '' },
  country: { type: String, trim: true, default: '' },
  dateOfBirth: { type: Date, default: null },
  resumeData: { type: mongoose.Schema.Types.Mixed, default: null },
  menteeProfile: { type: mongoose.Schema.Types.Mixed, default: null },
  clientProfile: { type: mongoose.Schema.Types.Mixed, default: null },
  clientProjects: [{ type: mongoose.Schema.Types.Mixed }],
  aiUsageCount: { type: Number, default: 0 },
  aiUsageDate:  { type: String, default: '' },
  resetOtp:       { type: String, default: null },
  resetOtpExpiry: { type: Date,   default: null },
  adminNote:      { type: String, trim: true, default: '' },
  jdQuota: {
    freeUsed:      { type: Number, default: 0 },
    paidRemaining: { type: Number, default: 0 },
    resetMonth:    { type: String, default: '' }, // "YYYY-MM"
    dailyUsed:     { type: Number, default: 0 },
    resetDay:      { type: String, default: '' }, // "YYYY-MM-DD"
  },
  // Tick2Test learning tracker fields
  points: { type: Number, default: 0 },
  top5CongratsSent: { type: Boolean, default: false },
  coinDiscountEmailSent: { type: Boolean, default: false },
  hasCoinDiscount: { type: Boolean, default: false },
  badges: [{ type: String }],
  // Job Post Links: unlock email sent at most once per Mon 6 AM IST week
  jobLinkUnlockEmailSentAt: { type: Date, default: null },
  // Admin-granted free premium access (activated immediately by admin)
  freePremiumGrant: {
    granted:   { type: Boolean, default: false },
    grantedAt: { type: Date, default: null },
    grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  // Premium services unlocked per user by admin
  premiumServices: [{
    key:        { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
    unlockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes:      { type: String, default: '' },
  }],
}, { timestamps: true });

userSchema.index({ userType: 1, hidden: 1, isDeleted: 1 });
userSchema.index({ role: 1 });
userSchema.index({ mentorshipAvailable: 1, hidden: 1, isDeleted: 1 });
userSchema.index({ freelanceAvailable: 1, hidden: 1, isDeleted: 1 });
// Compound index for /api/users/developers query
userSchema.index({ userType: 1, role: 1, hidden: 1, isDeleted: 1 });

userSchema.pre('save', async function (next) {
  if (this.isNew && !this.regNumber) {
    try {
      const count = await this.constructor.countDocuments();
      const last = await this.constructor.findOne({ regNumber: { $exists: true } })
        .sort({ regNumber: -1 })
        .select('regNumber');
      const maxReg = last?.regNumber || 0;
      this.regNumber = Math.max(count + 1, maxReg + 1);
    } catch (err) {
      return next(err);
    }
  }

  if (!this.isModified('password') || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Users registered before the paywall launched keep free access to opportunity listings.
const OPPORTUNITY_PAYWALL_CUTOFF = new Date('2026-09-26T15:00:00Z');

userSchema.methods.isGrandfatheredForOpportunities = function () {
  return !!(this.createdAt && new Date(this.createdAt) < OPPORTUNITY_PAYWALL_CUTOFF);
};

userSchema.methods.hasOpportunityAccess = function (type) {
  if (type === 'freelance') return !!this.freelanceUnlocked || this.isGrandfatheredForOpportunities();
  if (type === 'mentorship') return !!this.mentorshipUnlocked || this.isGrandfatheredForOpportunities();
  return false;
};

userSchema.methods.toPublicJSON = function () {
  const freelanceUnlocked = this.hasOpportunityAccess('freelance');
  const mentorshipUnlocked = this.hasOpportunityAccess('mentorship');

  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    avatar: this.avatar,
    role: this.role,
    userType: this.userType,
    phone: this.phone,
    linkedinUrl: this.linkedinUrl,
    githubUrl: this.githubUrl,
    leetcodeUrl: this.leetcodeUrl,
    portfolioUrl: this.portfolioUrl,
    cvUrl: this.cvUrl,
    companyName: this.companyName,
    companyWebsite: this.companyWebsite,
    industry: this.industry,
    requirements: this.requirements,
    isGoogleUser: !!this.googleId,
    createdAt: this.createdAt,
    followersCount: this.followers?.length || 0,
    badge: this.badge || 'new_member',
    bio: this.bio || '',
    designations: this.designations || [],
    freelanceAvailable: this.freelanceAvailable || false,
    freelanceRate: this.freelanceRate ?? null,
    freelanceUnlocked,
    mentorshipAvailable: this.mentorshipAvailable || false,
    mentorshipRate: this.mentorshipRate ?? null,
    mentorshipUnlocked,
    projectMonetizeCredits: this.projectMonetizeCredits || 0,
    mentorshipTech: this.mentorshipTech || [],
    familiarTech: this.familiarTech || [],
    mentorshipSchedule: this.mentorshipSchedule || null,
    languagePreference: this.languagePreference || [],
    regNumber: this.regNumber,
    joiningAvailability: this.joiningAvailability || '',
    currentSalary: this.currentSalary ?? null,
    expectedSalary: this.expectedSalary ?? null,
    preferredLocations: this.preferredLocations || [],
    jobMode: this.jobMode || [],
    yearsOfExperience: this.yearsOfExperience || '',
    menteeProfile: this.menteeProfile || null,
    clientProfile: this.clientProfile || null,
    clientProjects: this.clientProjects || [],
    gender: this.gender || '',
    place: this.place || '',
    district: this.district || '',
    state: this.state || '',
    country: this.country || '',
    dateOfBirth: this.dateOfBirth ?? null,
    isDeleted: this.isDeleted || false,
    deletedAt: this.deletedAt ?? null,
    onboardingComplete: this.onboardingComplete || false,
    points: this.points || 0,
    hasCoinDiscount: this.hasCoinDiscount || false,
  };
};

userSchema.methods.toAuthJSON = function () {
  const data = this.toPublicJSON();
  data.resumeData = this.resumeData;
  return data;
};

module.exports = mongoose.model('User', userSchema);
