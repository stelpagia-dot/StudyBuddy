import argparse
import csv
from pathlib import Path

import joblib
from sklearn.feature_extraction import DictVectorizer
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier, export_text
from sklearn.dummy import DummyClassifier


FEATURE_COLUMNS = [
    "shared_courses",
    "weekly_schedule_overlap_hours",
    "study_style_match",
    "meeting_format_match",
    "study_language_match",
    "distance_km",
    "weekly_study_hours_a",
    "weekly_study_hours_b",
    "segment_a",
    "segment_b",
]
NUMERIC_COLUMNS = {
    "shared_courses",
    "weekly_schedule_overlap_hours",
    "study_style_match",
    "meeting_format_match",
    "study_language_match",
    "distance_km",
    "weekly_study_hours_a",
    "weekly_study_hours_b",
}


def load_dataset(path):
    features = []
    labels = []
    with path.open(newline="", encoding="utf-8") as csv_file:
        reader = csv.DictReader(csv_file)
        required_columns = set(FEATURE_COLUMNS + ["successful_match"])
        missing_columns = required_columns - set(reader.fieldnames or [])
        if missing_columns:
            raise ValueError(f"Dataset is missing columns: {', '.join(sorted(missing_columns))}")

        for row in reader:
            feature_row = {}
            for column in FEATURE_COLUMNS:
                value = row[column]
                feature_row[column] = float(value) if column in NUMERIC_COLUMNS else value
            label = int(row["successful_match"])
            if label not in (0, 1):
                raise ValueError(f"successful_match must be 0 or 1, got {label}")
            features.append(feature_row)
            labels.append(label)

    if not features:
        raise ValueError("Dataset contains no rows")
    return features, labels


def main():
    parser = argparse.ArgumentParser(description="Train a depth-limited StudyBuddy decision tree.")
    base_dir = Path(__file__).resolve().parent
    parser.add_argument("--data", type=Path, default=base_dir / "studybuddy_matches.csv")
    parser.add_argument("--model", type=Path, default=base_dir / "studybuddy_decision_tree.joblib")
    parser.add_argument("--max-depth", type=int, default=4)
    args = parser.parse_args()

    if args.max_depth < 1:
        parser.error("--max-depth must be at least 1")

    features, labels = load_dataset(args.data)
    x_train, x_test, y_train, y_test = train_test_split(
        features,
        labels,
        test_size=0.20,
        random_state=42,
        stratify=labels,
    )

    model = Pipeline(
        [
            ("vectorizer", DictVectorizer(sparse=True)),
            ("tree", DecisionTreeClassifier(max_depth=args.max_depth, random_state=42)),
        ]
    )
    model.fit(x_train, y_train)

    baseline = DummyClassifier(strategy="most_frequent")
    baseline.fit([[0] for _ in y_train], y_train)
    baseline_test_accuracy = accuracy_score(y_test, baseline.predict([[0] for _ in y_test]))
    majority_class = baseline.predict([[0]])[0]

    print(f"Train accuracy: {model.score(x_train, y_train):.3f}")
    print(f"Test accuracy: {model.score(x_test, y_test):.3f}")
    print(f"Baseline test accuracy (always predict {majority_class}): {baseline_test_accuracy:.3f}")

    vectorizer = model.named_steps["vectorizer"]
    tree = model.named_steps["tree"]
    print("\nDecision tree:")
    print(export_text(tree, feature_names=vectorizer.get_feature_names_out().tolist(), decimals=2))

    args.model.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, args.model)
    print(f"Saved model: {args.model.resolve()}")


if __name__ == "__main__":
    main()
