from __future__ import annotations

import os
from datetime import datetime

from fastapi import APIRouter, Form, HTTPException, Request

from api import file_operations as fops
from api.core.config import PROJECT_ROOT
from api.core.identity import get_current_user_id

router = APIRouter()


def get_feedback_path() -> str:
    if fops.IS_DATABRICKS_APP:
        uc_catalog = os.environ.get("UC_CATALOG", "")
        uc_schema = os.environ.get("UC_SCHEMA", "")
        uc_volume = os.environ.get("UC_VOLUME", "")
        return f"/Volumes/{uc_catalog}/{uc_schema}/{uc_volume}/feedback"
    return str(PROJECT_ROOT / "data" / "feedback")


def get_backlog_path() -> str:
    if fops.IS_DATABRICKS_APP:
        uc_catalog = os.environ.get("UC_CATALOG", "")
        uc_schema = os.environ.get("UC_SCHEMA", "")
        uc_volume = os.environ.get("UC_VOLUME", "")
        return f"/Volumes/{uc_catalog}/{uc_schema}/{uc_volume}/backlog"
    return str(PROJECT_ROOT / "data" / "backlog")


@router.post("/api/feedback")
def submit_feedback(
    request: Request,
    name: str = Form(...),
    email: str = Form(...),
    region: str = Form(...),
    feedback: str = Form(...),
    sentiment: str = Form(...),
):
    try:
        user_id = get_current_user_id(request)
        feedback_data = {
            "id": f"{int(datetime.now().timestamp() * 1000)}",
            "name": name.strip(),
            "email": email.strip(),
            "region": region.strip(),
            "feedback": feedback.strip(),
            "sentiment": sentiment,
            "createdAt": datetime.now().isoformat(),
            "submittedBy": user_id,
        }
        feedback_path = get_feedback_path()
        fops.ensure_directory_exists(feedback_path)
        feedback_file = f"{feedback_path}/{feedback_data['id']}.json"
        fops.write_json_file(feedback_file, feedback_data)
        return {"success": True, "feedback_id": feedback_data["id"], "message": "Feedback submitted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to submit feedback: {str(e)}")


@router.get("/api/feedback")
def get_all_feedback(request: Request):
    try:
        feedback_path = get_feedback_path()
        all_feedback = []
        if fops.directory_exists(feedback_path):
            feedback_files = fops.list_directory(feedback_path)
            for feedback_file in feedback_files:
                if feedback_file.endswith(".json"):
                    try:
                        feedback_data = fops.read_json_file(feedback_file)
                        all_feedback.append(feedback_data)
                    except Exception:
                        continue
        all_feedback.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
        return {"feedbacks": all_feedback, "total": len(all_feedback)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load feedback: {str(e)}")


@router.post("/api/backlog")
def submit_backlog_item(request: Request, title: str = Form(...), description: str = Form(...)):
    try:
        user_id = get_current_user_id(request)
        backlog_item = {
            "id": f"{int(datetime.now().timestamp() * 1000)}",
            "title": title.strip(),
            "description": description.strip(),
            "votes": 0,
            "voters": [],
            "status": "open",
            "createdAt": datetime.now().isoformat(),
            "createdBy": user_id,
        }
        backlog_path = get_backlog_path()
        fops.ensure_directory_exists(backlog_path)
        backlog_file = f"{backlog_path}/{backlog_item['id']}.json"
        fops.write_json_file(backlog_file, backlog_item)
        return {"success": True, "item_id": backlog_item["id"], "message": "Feature request submitted successfully", "item": backlog_item}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to submit feature request: {str(e)}")


@router.get("/api/backlog")
def get_all_backlog_items(request: Request):
    try:
        backlog_path = get_backlog_path()
        all_items = []
        if fops.directory_exists(backlog_path):
            backlog_files = fops.list_directory(backlog_path)
            for backlog_file in backlog_files:
                if backlog_file.endswith(".json"):
                    try:
                        item_data = fops.read_json_file(backlog_file)
                        all_items.append(item_data)
                    except Exception:
                        continue
        all_items.sort(key=lambda x: (-x.get("votes", 0), x.get("createdAt", "")))
        return {"features": all_items, "total": len(all_items)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load backlog: {str(e)}")


@router.post("/api/backlog/{item_id}/vote")
def vote_on_backlog_item(request: Request, item_id: str):
    try:
        user_id = get_current_user_id(request)
        backlog_path = get_backlog_path()
        item_file = f"{backlog_path}/{item_id}.json"
        if not fops.file_exists(item_file):
            raise HTTPException(status_code=404, detail="Feature request not found")
        item_data = fops.read_json_file(item_file)
        if "voters" not in item_data:
            item_data["voters"] = []
        if user_id in item_data["voters"]:
            item_data["voters"].remove(user_id)
            item_data["votes"] = max(0, item_data.get("votes", 0) - 1)
            action = "removed"
        else:
            item_data["voters"].append(user_id)
            item_data["votes"] = item_data.get("votes", 0) + 1
            action = "added"
        fops.write_json_file(item_file, item_data)
        return {"success": True, "item_id": item_id, "votes": item_data["votes"], "hasVoted": user_id in item_data["voters"], "message": f"Vote {action} successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to vote: {str(e)}")

