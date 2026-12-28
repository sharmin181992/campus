import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronRight,
  LockKeyhole,
  Mail,
  MapPin,
  Shield,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";

export default function ProfilePage({
  onNotify,
  onCampusTeam,
  onJoinCampus,
}: {
  onNotify: (message: string) => void;
  onCampusTeam: () => void;
  onJoinCampus: () => void;
}) {
  const [privacy, setPrivacy] = useState(() =>
    window.localStorage.getItem("campusly.profileVisible") !== "false",
  );
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("Omar Faruk");
  const [department, setDepartment] = useState("Computer Science");
  const [studyYear, setStudyYear] = useState("3rd year");
  const [bio, setBio] = useState(
    "Curious about building things that bring people together. Usually found at the library, learning something new or looking for the best tea on campus.",
  );

  useEffect(() => {
    window.localStorage.setItem(
      "campusly.profileVisible",
      String(privacy),
    );
  }, [privacy]);
  return (
    <div className="subpage">
      <div className="section-heading profile-heading">
        <div>
          <span className="eyebrow">
            <span className="status-dot" /> YOUR CAMPUS ID
          </span>
          <h1>My profile</h1>
          <p>Make it easy for your campus community to know you.</p>
        </div>
        <button
          className="button button-outline"
          type="button"
          onClick={() => setEditing((current) => !current)}
        >
          {editing ? "Close editor" : "Edit profile"}
        </button>
      </div>
      {editing && (
        <section className="profile-panel profile-editor">
          <div className="profile-editor-grid">
            <label>
              Display name
              <input
                className="form-input"
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Department
              <input
                className="form-input"
                value={department}
                onChange={(event) => setDepartment(event.target.value)}
              />
            </label>
            <label>
              Study year
              <input
                className="form-input"
                value={studyYear}
                onChange={(event) => setStudyYear(event.target.value)}
              />
            </label>
          </div>
          <label>
            About
            <textarea
              className="form-input form-textarea"
              value={bio}
              maxLength={500}
              onChange={(event) => setBio(event.target.value)}
            />
          </label>
          <button
            className="button button-primary"
            type="button"
            disabled={!name.trim() || !department.trim()}
            onClick={() => {
              setEditing(false);
              onNotify("Your profile has been updated.");
            }}
          >
            Save profile
          </button>
        </section>
      )}
      <section className="profile-cover">
        <div className="profile-cover-shape" />
        <span className="avatar avatar-navy avatar-lg">OF</span>
        <div className="profile-cover-info">
          <h2>
            {name} <BadgeCheck size={17} />
          </h2>
          <p>{department} · {studyYear}</p>
          <span>
            <MapPin size={14} /> BRAC University, Dhaka
          </span>
        </div>
        <span className="verified-badge">
          <Check size={13} /> Verified student
        </span>
      </section>
      <div className="profile-grid">
        <div className="profile-main">
          <section className="profile-panel">
            <div className="panel-title-row">
              <h3>About me</h3>
              <button
                className="text-icon-button"
                type="button"
                onClick={() => onNotify("Your intro is ready to edit.")}
              >
                Edit <ArrowRight size={14} />
              </button>
            </div>
            <p className="profile-about">
              {bio}
            </p>
            <div className="profile-tags">
              <span>Computer Science</span>
              <span>Study groups</span>
              <span>Football</span>
            </div>
          </section>
          <section className="profile-panel">
            <div className="panel-title-row">
              <h3>Campus activity</h3>
              <span className="profile-activity-label">THIS SEMESTER</span>
            </div>
            <div className="activity-stats">
              <div>
                <strong>8</strong>
                <span>posts shared</span>
              </div>
              <div>
                <strong>14</strong>
                <span>helpful replies</span>
              </div>
              <div>
                <strong>3</strong>
                <span>study circles</span>
              </div>
            </div>
          </section>
        </div>
        <aside className="profile-side">
          <section className="profile-panel verification-panel">
            <span className="verified-large">
              <BadgeCheck size={21} />
            </span>
            <div>
              <h3>Campus verified</h3>
              <p>Your student status is confirmed.</p>
            </div>
            <div className="verification-details">
              <span>
                <Mail size={14} /> University email
              </span>
              <span>
                omar.faruk@bracu.ac.bd <Check size={13} />
              </span>
              <button
                className="verification-flow-link"
                type="button"
                onClick={onJoinCampus}
              >
                Preview verification flow <ArrowRight size={13} />
              </button>
            </div>
          </section>
          <section className="profile-panel privacy-panel">
            <div className="panel-title-row">
              <h3>Privacy</h3>
              <LockKeyhole size={16} />
            </div>
            <p>Control how your campus community sees your profile.</p>
            <button
              className="privacy-toggle-row"
              type="button"
              aria-pressed={privacy}
              onClick={() => setPrivacy(!privacy)}
            >
              <span>
                <strong>Visible to verified students</strong>
                <small>
                  {privacy
                    ? "Your profile is discoverable on campus"
                    : "Your profile is hidden from campus"}
                </small>
              </span>
              <span className={`toggle ${privacy ? "toggle-on" : ""}`}>
                <span />
              </span>
            </button>
          </section>
          <button
            className="profile-team-link"
            type="button"
            onClick={onCampusTeam}
          >
            <span className="team-link-icon">
              <Users size={17} />
            </span>
            <span>
              <strong>Campus team</strong>
              <small>Ambassadors & community help</small>
            </span>
            <ChevronRight size={16} />
          </button>
        </aside>
      </div>
      <div className="account-safety-line">
        <Shield size={16} />
        <span>
          Your profile is only shown within your verified campus community.
        </span>
        <button
          type="button"
          onClick={() =>
            onNotify(
              "Your privacy and safety options are always available here.",
            )
          }
        >
          Privacy & safety <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
