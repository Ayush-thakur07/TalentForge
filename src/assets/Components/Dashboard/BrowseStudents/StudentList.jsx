import StudentCard from "./StudentCard";

function StudentList({
    students,
    connectionStatusById = {},
    connectingIds = {},
    onConnect,
}) {
    return (
        <div className="student-grid">
            {students.map((student) => {
                const targetId = student.uid || student.id;
                return (
                    <StudentCard
                        key={targetId}
                        student={student}
                        matchScore={student.matchScore}
                        connectionStatus={connectionStatusById[targetId] || "none"}
                        connecting={Boolean(connectingIds[targetId])}
                        onConnect={onConnect}
                    />
                );
            })}
        </div>
    );
}

export default StudentList;
