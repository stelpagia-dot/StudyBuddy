import argparse
import json
import math
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import joblib


ROOT = Path(__file__).resolve().parent
MODEL = joblib.load(ROOT / "studybuddy_decision_tree.joblib")
FEATURE_NAMES = MODEL.named_steps["vectorizer"].get_feature_names_out().tolist()
TREE = MODEL.named_steps["tree"].tree_
CLASSES = MODEL.named_steps["tree"].classes_.tolist()
SUCCESS_INDEX = CLASSES.index(1)

SEGMENTS = [
    "Steady Planner",
    "Exam Sprinter",
    "Problem-Solving Partner",
    "Quiet Focuser",
    "Accountability Seeker",
]
STUDY_STYLES = [
    "Structured weekly plan",
    "Exam-focused sprints",
    "Collaborative problem-solving",
    "Quiet deep work",
    "Goals and check-ins",
]
MEETING_FORMATS = ["In person", "Online", "Either"]
LANGUAGES = ["Greek", "English", "Greek and English"]

SAMPLE_PROFILES = [
    {
        "id": "eleni-p",
        "name": "Eleni P.",
        "bio": "Turns big exam goals into small weekly wins.",
        "segment": "Steady Planner",
        "courses": ["Calculus II", "Statistics", "Data Structures"],
        "free_hours": 14,
        "weekly_study_hours": 12,
        "study_style": "Structured weekly plan",
        "meeting_format": "In person",
        "language": "Greek",
        "location_distance_km": 1.2,
    },
    {
        "id": "nikos-g",
        "name": "Nikos G.",
        "bio": "Best with a whiteboard and a focused sprint.",
        "segment": "Exam Sprinter",
        "courses": ["Calculus II", "Physics II", "Linear Algebra"],
        "free_hours": 9,
        "weekly_study_hours": 10,
        "study_style": "Exam-focused sprints",
        "meeting_format": "Online",
        "language": "Greek and English",
        "location_distance_km": 7.2,
    },
    {
        "id": "maria-a",
        "name": "Maria A.",
        "bio": "Learns by talking through tricky problems.",
        "segment": "Problem-Solving Partner",
        "courses": ["Data Structures", "Algorithms", "Statistics"],
        "free_hours": 12,
        "weekly_study_hours": 11,
        "study_style": "Collaborative problem-solving",
        "meeting_format": "In person",
        "language": "Greek and English",
        "location_distance_km": 3.4,
    },
    {
        "id": "dimitris-i",
        "name": "Dimitris I.",
        "bio": "Quiet sessions, clear goals, no distractions.",
        "segment": "Quiet Focuser",
        "courses": ["Statistics", "Databases", "Data Structures"],
        "free_hours": 11,
        "weekly_study_hours": 13,
        "study_style": "Quiet deep work",
        "meeting_format": "In person",
        "language": "Greek",
        "location_distance_km": 2.5,
    },
    {
        "id": "sofia-n",
        "name": "Sofia N.",
        "bio": "A friendly check-in helps me get started.",
        "segment": "Accountability Seeker",
        "courses": ["Calculus II", "Statistics", "Intro Psychology"],
        "free_hours": 10,
        "weekly_study_hours": 8,
        "study_style": "Goals and check-ins",
        "meeting_format": "Either",
        "language": "Greek",
        "location_distance_km": 4.1,
    },
    {
        "id": "giorgos-k",
        "name": "Giorgos K.",
        "bio": "Likes steady progress and a shared study plan.",
        "segment": "Steady Planner",
        "courses": ["Linear Algebra", "Physics II", "Calculus II"],
        "free_hours": 16,
        "weekly_study_hours": 14,
        "study_style": "Structured weekly plan",
        "meeting_format": "Online",
        "language": "Greek and English",
        "location_distance_km": 8.3,
    },
    {
        "id": "katerina-m",
        "name": "Katerina M.",
        "bio": "Turns lecture notes into questions and answers.",
        "segment": "Problem-Solving Partner",
        "courses": ["Microeconomics", "Statistics", "Financial Accounting"],
        "free_hours": 8,
        "weekly_study_hours": 9,
        "study_style": "Collaborative problem-solving",
        "meeting_format": "Online",
        "language": "Greek",
        "location_distance_km": 5.7,
    },
    {
        "id": "andreas-t",
        "name": "Andreas T.",
        "bio": "Uses short study blocks and weekly milestones.",
        "segment": "Accountability Seeker",
        "courses": ["Data Structures", "Algorithms", "Databases"],
        "free_hours": 13,
        "weekly_study_hours": 10,
        "study_style": "Goals and check-ins",
        "meeting_format": "Either",
        "language": "Greek and English",
        "location_distance_km": 1.9,
    },
    {
        "id": "irini-l",
        "name": "Irini L.",
        "bio": "Preparing for exams with calm, focused sessions.",
        "segment": "Exam Sprinter",
        "courses": ["Organic Chemistry", "Biology", "Statistics"],
        "free_hours": 7,
        "weekly_study_hours": 7,
        "study_style": "Exam-focused sprints",
        "meeting_format": "In person",
        "language": "Greek",
        "location_distance_km": 11.6,
    },
    {
        "id": "panos-v",
        "name": "Panos V.",
        "bio": "Happy to work quietly, then compare solutions.",
        "segment": "Quiet Focuser",
        "courses": ["Algorithms", "Linear Algebra", "Physics II"],
        "free_hours": 15,
        "weekly_study_hours": 12,
        "study_style": "Quiet deep work",
        "meeting_format": "Either",
        "language": "Greek and English",
        "location_distance_km": 6.4,
    },
]


def send_json(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.end_headers()
    handler.wfile.write(body)


def validate_profile(payload):
    if not isinstance(payload, dict):
        raise ValueError("Profile data must be an object.")

    courses = payload.get("courses")
    if not isinstance(courses, list) or not 1 <= len(courses) <= 15:
        raise ValueError("Enter between 1 and 15 courses.")
    courses = [str(course).strip() for course in courses]
    if any(not course or len(course) > 80 for course in courses):
        raise ValueError("Each course must contain 1 to 80 characters.")

    choices = {
        "study_style": STUDY_STYLES,
        "meeting_format": MEETING_FORMATS,
        "language": LANGUAGES,
        "segment": SEGMENTS,
    }
    clean = {"courses": courses}
    for field, allowed in choices.items():
        value = payload.get(field)
        if value not in allowed:
            raise ValueError(f"Choose a valid {field.replace('_', ' ')}.")
        clean[field] = value

    numeric_fields = {
        "free_hours": (1, 30, "Free hours per week"),
        "weekly_study_hours": (1, 30, "Weekly study hours"),
        "location_distance_km": (0, 50, "Distance from campus hub"),
    }
    for field, (minimum, maximum, label) in numeric_fields.items():
        try:
            value = float(payload[field])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"{label} must be a number.") from None
        if not math.isfinite(value) or not minimum <= value <= maximum:
            raise ValueError(f"{label} must be between {minimum} and {maximum}.")
        clean[field] = value
    return clean


def compatible_styles(style_a, style_b):
    if style_a == style_b:
        return True
    compatible_pairs = {
        frozenset(("Structured weekly plan", "Goals and check-ins")),
        frozenset(("Exam-focused sprints", "Collaborative problem-solving")),
    }
    return frozenset((style_a, style_b)) in compatible_pairs


def compatible_formats(format_a, format_b):
    return format_a == format_b or "Either" in (format_a, format_b)


def compatible_languages(language_a, language_b):
    language_options = {
        "Greek": {"Greek"},
        "English": {"English"},
        "Greek and English": {"Greek", "English"},
    }
    return bool(language_options[language_a] & language_options[language_b])


def describe_path_step(feature_name, value, threshold, went_left, profile, candidate):
    side = "at or below" if went_left else "above"
    if feature_name == "shared_courses":
        return f"You share {int(value)} course(s), {side} the model's {threshold:g}-course cutoff."
    if feature_name == "weekly_schedule_overlap_hours":
        return (
            f"Estimated shared free time is {value:.1f} hours/week, {side} "
            f"the model's {threshold:g}-hour cutoff."
        )
    if feature_name == "study_style_match":
        fit = "compatible" if value > 0.5 else "not marked compatible"
        return f"Your study styles are {fit}; this follows the {side}-0.5 branch."
    if feature_name == "meeting_format_match":
        fit = "compatible" if value > 0.5 else "not compatible"
        return f"Your meeting formats are {fit}; this follows the {side}-0.5 branch."
    if feature_name == "study_language_match":
        fit = "compatible" if value > 0.5 else "not compatible"
        return f"Your study languages are {fit}; this follows the {side}-0.5 branch."
    if feature_name == "distance_km":
        return (
            f"Estimated distance is {value:.1f} km, {side} "
            f"the model's {threshold:g}-km cutoff."
        )
    if feature_name == "weekly_study_hours_a":
        return (
            f"Your weekly study goal is {value:.1f} hours, {side} "
            f"the model's {threshold:g}-hour cutoff."
        )
    if feature_name == "weekly_study_hours_b":
        return (
            f"{candidate['name']}'s weekly study goal is {value:.1f} hours, {side} "
            f"the model's {threshold:g}-hour cutoff."
        )
    if feature_name.startswith("segment_a="):
        segment = feature_name.split("=", 1)[1]
        result = "is" if value > 0.5 else "is not"
        return f"Your segment {result} {segment}."
    if feature_name.startswith("segment_b="):
        segment = feature_name.split("=", 1)[1]
        result = "is" if value > 0.5 else "is not"
        return f"{candidate['name']}'s segment {result} {segment}."
    return f"The model checked {feature_name} and followed the {side} branch."


def explain_prediction(features, profile, candidate):
    vectorizer = MODEL.named_steps["vectorizer"]
    encoded = vectorizer.transform([features])
    node = 0
    path = []
    while TREE.children_left[node] != TREE.children_right[node]:
        feature_index = TREE.feature[node]
        feature_name = FEATURE_NAMES[feature_index]
        value = float(encoded[0, feature_index])
        threshold = float(TREE.threshold[node])
        went_left = value <= threshold
        path.append(
            describe_path_step(feature_name, value, threshold, went_left, profile, candidate)
        )
        node = TREE.children_left[node] if went_left else TREE.children_right[node]
    return path


def make_features(profile, candidate):
    user_courses = {course.casefold() for course in profile["courses"]}
    candidate_courses = {course.casefold() for course in candidate["courses"]}
    shared_courses = len(user_courses & candidate_courses)
    estimated_overlap = round(min(profile["free_hours"], candidate["free_hours"]) * 0.55, 1)
    distance = round(
        abs(profile["location_distance_km"] - candidate["location_distance_km"]),
        1,
    )
    features = {
        "shared_courses": float(shared_courses),
        "weekly_schedule_overlap_hours": estimated_overlap,
        "study_style_match": float(
            compatible_styles(profile["study_style"], candidate["study_style"])
        ),
        "meeting_format_match": float(
            compatible_formats(profile["meeting_format"], candidate["meeting_format"])
        ),
        "study_language_match": float(
            compatible_languages(profile["language"], candidate["language"])
        ),
        "distance_km": distance,
        "weekly_study_hours_a": profile["weekly_study_hours"],
        "weekly_study_hours_b": candidate["weekly_study_hours"],
        "segment_a": profile["segment"],
        "segment_b": candidate["segment"],
    }
    facts = {
        "shared_courses": shared_courses,
        "estimated_overlap_hours": estimated_overlap,
        "distance_km": distance,
        "study_style_match": bool(features["study_style_match"]),
        "meeting_format_match": bool(features["meeting_format_match"]),
        "study_language_match": bool(features["study_language_match"]),
    }
    return features, facts


def get_recommendations(profile):
    recommendations = []
    for candidate in SAMPLE_PROFILES:
        features, facts = make_features(profile, candidate)
        probabilities = MODEL.predict_proba([features])[0]
        probability = float(probabilities[SUCCESS_INDEX])
        recommendations.append(
            {
                **candidate,
                "probability": probability,
                "probability_percent": round(probability * 100),
                "match_facts": facts,
                "decision_path": explain_prediction(features, profile, candidate),
            }
        )
    recommendations.sort(key=lambda item: item["probability"], reverse=True)
    return recommendations


class StudyBuddyHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/profiles":
            send_json(self, 200, {"profiles": SAMPLE_PROFILES})
            return
        if path == "/api/health":
            send_json(self, 200, {"status": "ok", "model_depth": int(MODEL.named_steps["tree"].get_depth())})
            return

        static_files = {
            "/": ("index.html", "text/html; charset=utf-8"),
            "/index.html": ("index.html", "text/html; charset=utf-8"),
            "/styles.css": ("styles.css", "text/css; charset=utf-8"),
            "/app.js": ("app.js", "text/javascript; charset=utf-8"),
        }
        entry = static_files.get(path)
        if entry is None:
            self.send_error(404)
            return
        filename, content_type = entry
        body = (ROOT / filename).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; "
            "img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
        )
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if urlsplit(self.path).path != "/api/recommendations":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            send_json(self, 400, {"error": "Invalid request length."})
            return
        if not 0 < length <= 32_768:
            send_json(self, 413, {"error": "Request must be between 1 byte and 32 KB."})
            return
        try:
            payload = json.loads(self.rfile.read(length))
            profile = validate_profile(payload)
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as error:
            send_json(self, 400, {"error": str(error) or "Invalid profile data."})
            return
        send_json(self, 200, {"recommendations": get_recommendations(profile)})

    def log_message(self, format_string, *args):
        print(f"[StudyBuddy] {self.address_string()} - {format_string % args}")


def main():
    parser = argparse.ArgumentParser(description="Run the local StudyBuddy demo.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), StudyBuddyHandler)
    print(f"StudyBuddy is running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping StudyBuddy.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
