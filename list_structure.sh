#!/bin/bash

# A script to display the project structure in a tree-like format.
#
# Usage:
#   ./list_structure.sh [directory]
#
# If no directory is provided, it will list the structure of the current directory.

# --- Configuration ---
# Add any directories or files you want to ignore to this list, separated by |
# Example: IGNORE_LIST=".git|node_modules|__pycache__|.vscode"
IGNORE_LIST=".git|node_modules|dist|build|target"

# --- Script Logic ---

# Check for a directory argument, otherwise use the current directory
START_DIR="${1:-.}"

# Check if the starting directory exists
if [ ! -d "$START_DIR" ]; then
    echo "Error: Directory '$START_DIR' not found."
    exit 1
fi

# The core recursive function
# $1: current directory
# $2: prefix for indentation
list_structure() {
    local current_dir="$1"
    local prefix="$2"
    
    # Get a list of items, excluding '.' and '..', and sort them
    # `ls -A` includes hidden files but not . and ..
    local items=$(ls -A "$current_dir")
    
    # If the directory is empty, return
    [ -z "$items" ] && return
    
    local count=0
    local total=$(echo "$items" | wc -l)

    # Loop through each item in the directory
    echo "$items" | while IFS= read -r item; do
        count=$((count + 1))
        
        # Check if the item should be ignored
        if [[ "$item" =~ ^($IGNORE_LIST)$ ]]; then
            continue
        fi

        local full_path="$current_dir/$item"
        
        # Determine the tree branch character
        if [ "$count" -eq "$total" ]; then
            # Last item in the list
            connector="└──"
            new_prefix="${prefix}    "
        else
            # Not the last item
            connector="├──"
            new_prefix="${prefix}│   "
        fi

        echo "${prefix}${connector} ${item}"

        # If it's a directory, make a recursive call
        if [ -d "$full_path" ]; then
            list_structure "$full_path" "$new_prefix"
        fi
    done
}

# --- Main Execution ---
echo "$START_DIR"
list_structure "$START_DIR" ""